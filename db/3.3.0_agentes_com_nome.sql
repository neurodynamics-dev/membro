-- ============================================================
-- SOMA 3.3.0: AGENTES COM NOME
--
--   . Cada pessoa cria os seus agentes (secretaria, busca de editais, atas), com
--     nome, finalidade e instruções. Cada um tem o próprio endereço de conector:
--     .../functions/v1/mcp/a/<chave>. O endereço não é segredo: só entra quem criou.
--   . Quem se conecta por ele é ligado ao agente, e tudo o que grava sai assinado
--     com o nome do agente (via_conector), no lugar do nome do aplicativo.
--   . O SOMA guarda o que cada agente fez, e só a pessoa responsável lê.
--   . Um agente, uma conexão: conectar em outro aplicativo encerra a anterior.
--   . O aplicativo ganha outro client_id a cada conexão. A conexão geral refeita
--     volta ao mesmo registro, e o corte de quem cuida vale também para a nova.
-- Pré-requisito: 3.2.2. Idempotente. Antes de publicar a função mcp 1.4.0.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.conector_permissoes()') is null then raise exception using message = 'Falta aplicar a db/3.2.2 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- 1. tabelas: só as funções daqui leem e gravam ---------------------------------------------
alter table public.agentes_ia add column if not exists chave text, add column if not exists instrucoes text;
create unique index if not exists agentes_chave on public.agentes_ia (chave) where chave is not null;
-- os client_id que o agente já teve: o histórico atravessa a reconexão
create table if not exists public.agente_conexoes (
  agente_id   uuid not null references public.agentes_ia(id) on delete cascade,
  conector_id text not null,
  desde       timestamptz not null default now(),
  primary key (agente_id, conector_id));
insert into public.agente_conexoes (agente_id, conector_id, desde) select id, conector_id, criado_em from public.agentes_ia where conector_id is not null on conflict do nothing;
-- o que o agente fez: uma linha por coisa, com a última vez em que mexeu nela
create table if not exists public.agente_feitos (
  agente_id  uuid not null references public.agentes_ia(id) on delete cascade,
  tipo       text not null,
  ref        text not null,
  acao       text not null check (acao in ('criou', 'mudou')),
  titulo     text not null,
  href       text,
  em         timestamptz not null default now(),
  primary key (agente_id, tipo, ref));
create index if not exists agente_feitos_em on public.agente_feitos (agente_id, em desc);
do $$ declare t text; begin
  foreach t in array array['agente_conexoes', 'agente_feitos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- 2. a chave, no endereço --------------------------------------------------------------------
create or replace function public.agente_chave_nova(p_nome text)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v_base text := btrim(left(coalesce(nullif(public.feed_slugificar(p_nome), ''), 'agente'), 40), '-'); v text;
begin
  loop v := v_base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6); exit when not exists (select 1 from agentes_ia where chave = v); end loop;
  return v;
end $$;
-- o agente que nunca teve conector passa a poder ter
update public.agentes_ia set chave = public.agente_chave_nova(nome) where chave is null and conector_id is null and situacao <> 'revogado';

-- 3. quem é o agente desta conexão, e com que nome ele assina -----------------------------------
create or replace function public.conector_agente()
returns public.agentes_ia language sql stable security definer set search_path = public as $$
  select a from agentes_ia a where a.conector_id = public.conector_atual() and a.dono = public.portal_registro_atual() and a.situacao <> 'revogado' limit 1
$$;
create or replace function public.conector_rotulo()
returns text language plpgsql stable security definer set search_path = public as $$
declare v_id text := public.conector_atual(); v_nome text; a agentes_ia;
begin
  if v_id is null then return null; end if;
  a := public.conector_agente();
  if a.chave is not null then return left(a.nome, 60); end if;
  begin
    execute 'select c.client_name from auth.oauth_clients c where c.id::text = $1 or to_jsonb(c) ->> ''client_id'' = $1 limit 1' into v_nome using v_id;
  exception when others then v_nome := null; end;
  return left(coalesce(nullif(btrim(v_nome), ''), 'conector'), 60);
end $$;

-- 4. a conexão vale? o corte de quem cuida alcança a conexão geral refeita, que chega com outro client_id
create or replace function public.conector_barrado(p_conta uuid, p_conector text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from contas_bloqueadas where conta = p_conta) then 'desativado'
    when not exists (select 1 from perfis p left join membros m on m.registro = p.registro where p.id = p_conta
                       and case when m.registro is null then p.papel = 'admin' else public.membro_na_equipe(m.status) end) then 'desativado'
    when exists (select 1 from agentes_ia a where a.conector_id = p_conector
       and (a.corte_geral or (a.dono = (select registro from perfis where id = p_conta) and (a.situacao <> 'ativo' or a.vence_em < now())
              and not exists (select 1 from agentes_ia b where b.conector_id = a.conector_id and b.dono = a.dono and b.situacao = 'ativo' and b.vence_em >= now())))) then 'cortado'
    when p_conector is not null and exists (select 1 from agentes_ia a where a.dono = (select registro from perfis where id = p_conta) and a.corte_geral and a.chave is null and a.conector = public.conector_nome(p_conector))
       and not exists (select 1 from agentes_ia b where b.conector_id = p_conector and b.chave is not null) then 'cortado' end
$$;

-- 5. o registro: pelo endereço do agente, liga ao agente; pelo geral, à conexão geral --------------
create or replace function public.agente_ligar(p_agente uuid, p_conector text)
returns void language plpgsql security definer set search_path = public as $$
declare a agentes_ia; v_antes text;
begin
  select * into a from agentes_ia where id = p_agente for update;
  if a.conector_id is not distinct from p_conector then return; end if;
  v_antes := a.conector_id;
  update agentes_ia set conector_id = p_conector, conector = public.conector_nome(p_conector), mudou_em = now() where id = a.id returning * into a;
  insert into agente_conexoes (agente_id, conector_id) values (a.id, p_conector) on conflict do nothing;
  if v_antes is not null then
    -- avisos e resumo são do agente, e o só leitura é o que a pessoa marcou agora, ao permitir
    insert into conector_preferencias (conta, conector_id, avisos, resumo, ultimo_aviso, ultimo_resumo)
      select conta, p_conector, avisos, resumo, ultimo_aviso, ultimo_resumo from conector_preferencias where conta = auth.uid() and conector_id = v_antes
      on conflict (conta, conector_id) do update set avisos = excluded.avisos, resumo = excluded.resumo, ultimo_aviso = excluded.ultimo_aviso, ultimo_resumo = excluded.ultimo_resumo;
    perform public.conector_encerrar(auth.uid(), v_antes);
  end if;
  perform public.registrar_ato('agente', 'mudou', a.nome || ' foi conectado, por ' || a.conector, a.dono, null, null, jsonb_build_object('agente_id', a.id));
end $$;

drop function if exists public.conector_registrar();
create or replace function public.conector_registrar(p_agente text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_c text := public.conector_atual(); v_reg integer := public.portal_registro_atual(); v_nome text; v_ate timestamptz; v_esc text[]; a agentes_ia;
begin
  -- 'desativado' sem olhar os agentes: conta bloqueada ou fora da equipe
  if v_c is null or v_reg is null or public.conector_barrado(auth.uid(), null) is not null or public.conta_quiosque() or public.conta_externa() or public.conector_vencido() then return null; end if;
  if p_agente is not null then
    select * into a from agentes_ia where chave = p_agente and situacao <> 'revogado';
    if a.id is null then return 'agente_nao_encontrado'; end if;
    if a.dono is distinct from v_reg then return 'agente_de_outra_pessoa'; end if;
    if a.conector_id is distinct from v_c then
      -- a mesma conexão não serve a dois agentes, e a mais nova vence
      if exists (select 1 from agentes_ia where conector_id = v_c and dono = v_reg and situacao <> 'revogado')
         or exists (select 1 from public.sessoes_de(auth.uid()) s where s.conector_id = a.conector_id and s.criada_em > public.conector_desde()) then return 'agente_trocado'; end if;
      perform public.agente_ligar(a.id, v_c);
    end if;
  else
    if public.conector_barrado(auth.uid(), v_c) = 'cortado' and exists (select 1 from agentes_ia where corte_geral and (conector_id = v_c or (dono = v_reg and chave is null and conector = public.conector_nome(v_c)))) then return null; end if;
    select * into a from agentes_ia where conector_id = v_c and dono = v_reg and situacao <> 'revogado';
    if a.id is null then
      -- revogado: só um login novo refaz, não a sessão que já existia
      if exists (select 1 from agentes_ia where conector_id = v_c and dono = v_reg and mudou_em >= public.conector_desde()) then return null; end if;
      v_nome := public.conector_nome(v_c);
      -- o mesmo aplicativo, conectado de novo: volta ao registro que ficou sem sessão
      select * into a from agentes_ia x where x.dono = v_reg and x.chave is null and x.situacao <> 'revogado' and x.conector = v_nome and x.conector_id is not null
         and not exists (select 1 from public.sessoes_de(auth.uid()) s where s.conector_id = x.conector_id) order by x.mudou_em desc limit 1;
      if a.id is not null then perform public.agente_ligar(a.id, v_c);
      else
        insert into agentes_ia (nome, dono, para_que, conector_id, conector, vence_em, criado_por) values (v_nome, v_reg, 'Uso geral', v_c, v_nome, now(), v_reg)
        on conflict (conector_id, dono) where situacao <> 'revogado' and conector_id is not null do nothing returning * into a;
        if a.id is null then return null; end if;   -- outra chamada da mesma conexão chegou antes
        insert into agente_conexoes (agente_id, conector_id) values (a.id, v_c) on conflict do nothing;
        perform public.registrar_ato('agente', 'registrou', a.nome || ' foi conectado', v_reg, null, null, jsonb_build_object('agente_id', a.id));
      end if;
    end if;
  end if;
  if a.situacao <> 'ativo' then return null; end if;
  select max(s.criada_em) + public.conector_prazo() into v_ate from public.sessoes_de(auth.uid()) s where s.conector_id = v_c;
  update agentes_ia set vence_em = v_ate, para_que = case when chave is null then 'Uso geral' else para_que end, mudou_em = now()
   where id = a.id and (vence_em is distinct from v_ate or (chave is null and para_que <> 'Uso geral'));
  -- só depois do registro valer: com ele vencido, a conta conta como cortada e nada é permitido
  v_esc := public.conector_permissoes();
  update agentes_ia set escopos = v_esc, mudou_em = now() where id = a.id and escopos is distinct from v_esc;
  return null;
end $$;

drop function if exists public.conector_estado();
create or replace function public.conector_estado(p_agente text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_c text := public.conector_atual(); v_b text; p conector_preferencias; v_d timestamptz; a agentes_ia;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  if v_c is null then return jsonb_build_object('status', case when public.conta_ativa() then 'ok' else 'desativado' end, 'so_leitura', false); end if;
  -- o registro não pode derrubar a conexão geral: se falhar, fica no log e a conferência abaixo decide
  begin v_b := public.conector_registrar(p_agente); exception when others then raise warning 'conector_registrar: %', sqlerrm; if p_agente is not null then return jsonb_build_object('status', 'falhou'); end if; end;
  if v_b is not null then
    -- endereço que não é desta pessoa: a sessão recém-aberta não fica valendo sem agente
    if public.conector_agente() is null then perform public.conector_encerrar(auth.uid(), v_c); end if;
    return jsonb_build_object('status', v_b); end if;
  v_b := public.conector_barrado(auth.uid(), v_c);
  if v_b is null and (public.conta_quiosque() or public.conta_externa()) then v_b := 'desativado'; end if;
  if v_b is not null then
    if v_b = 'desativado' then perform public.conector_encerrar(auth.uid(), v_c); end if;
    return jsonb_build_object('status', v_b); end if;
  if public.conector_vencido() then
    perform public.conector_encerrar(auth.uid(), v_c, now() - public.conector_prazo());
    return jsonb_build_object('status', 'reconectar'); end if;
  v_d := public.conector_desde(); a := public.conector_agente();
  select * into p from conector_preferencias where conta = auth.uid() and conector_id = v_c;
  return jsonb_build_object('status', 'ok', 'so_leitura', coalesce(p.so_leitura, false), 'avisos', coalesce(p.avisos, true), 'resumo', coalesce(p.resumo, 'nao'), 'vale_ate', v_d + public.conector_prazo())
      || case when a.chave is not null then jsonb_build_object('agente', jsonb_build_object('nome', a.nome, 'para_que', a.para_que, 'instrucoes', a.instrucoes)) else '{}'::jsonb end;
end $$;

-- a tela de permissão pergunta qual agente está sendo conectado: o endereço vem no pedido do OAuth
create or replace function public.conector_pedido(p_autorizacao text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_url text; v_chave text; a agentes_ia;
begin
  if public.acesso_barrado(true) is not null then return jsonb_build_object('status', public.acesso_barrado(true)); end if;
  begin execute 'select resource from auth.oauth_authorizations where authorization_id = $1 and (user_id is null or user_id = $2)' into v_url using p_autorizacao, auth.uid();
  exception when undefined_table or undefined_column or insufficient_privilege then v_url := null; end;
  v_chave := substring(v_url from '/mcp/a/([a-z0-9-]+)/?$');
  if v_chave is null then return jsonb_build_object('status', 'ok', 'agente', null); end if;
  select * into a from agentes_ia where chave = v_chave and situacao <> 'revogado';
  if a.id is null then return jsonb_build_object('status', 'agente_nao_encontrado'); end if;
  if a.dono is distinct from public.portal_registro_atual() then return jsonb_build_object('status', 'agente_de_outra_pessoa'); end if;
  return jsonb_build_object('status', 'ok', 'agente', jsonb_build_object('nome', a.nome, 'para_que', a.para_que));
end $$;

-- 6. o que cada agente fez ---------------------------------------------------------------------
create or replace function public.agente_anotar()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ag uuid; n jsonb; v_tipo text := tg_argv[0]; v_ref text; v_tit text; v_href text;
begin
  if public.conector_atual() is null then return null; end if;
  -- a anotação não pode impedir a gravação
  begin
    v_ag := (public.conector_agente()).id;
    if v_ag is null then return null; end if;
    n := to_jsonb(new);
    case v_tipo
      when 'atividade' then v_ref := n ->> 'codigo'; v_tit := n ->> 'titulo'; v_href := '#/atividades/card/' || v_ref;
      when 'comentario' then v_ref := n ->> 'id'; select codigo into v_href from atividades where id = (n ->> 'atividade_id')::uuid; v_tit := 'Comentário em ' || v_href; v_href := '#/atividades/card/' || v_href;
      when 'evento' then v_ref := n ->> 'id'; v_tit := n ->> 'titulo'; v_href := '#/agenda/evento/' || v_ref;
      when 'rascunho' then v_ref := n ->> 'id'; v_tit := n ->> 'assunto'; v_href := '#/caixa/email/' || v_ref;
      when 'solicitacao' then select protocolo, protocolo || coalesce(', ' || titulo, '') into v_ref, v_tit from portal_solicitacoes where id = (n ->> 'solicitacao_id')::uuid; v_href := '#/pedidos/' || v_ref;
      when 'feed' then v_ref := n ->> 'id'; v_tit := n ->> 'titulo'; v_href := '#/servicos/feed/editorial';
      when 'falta' then v_ref := n ->> 'id'; v_tit := 'Justificativa de ausência'; v_href := '#/acompanhamento/reunioes/' || (n ->> 'reuniao_id');
      when 'treinamento' then v_ref := n ->> 'codigo'; v_tit := n ->> 'titulo'; v_href := '#/treinamentos/' || v_ref;
      when 'publicacao' then v_ref := n ->> 'codigo'; v_tit := n ->> 'titulo'; v_href := '#/studio/' || v_ref;
      else return null;
    end case;
    if v_ref is null then return null; end if;
    insert into agente_feitos (agente_id, tipo, ref, acao, titulo, href) values (v_ag, v_tipo, v_ref, case tg_op when 'INSERT' then 'criou' else 'mudou' end, left(coalesce(nullif(btrim(v_tit), ''), 'Sem título'), 200), v_href)
      on conflict (agente_id, tipo, ref) do update set titulo = excluded.titulo, em = now();
  exception when others then raise warning 'agente_anotar (%): %', v_tipo, sqlerrm; end;
  return null;
end $$;
do $$ declare t record; begin
  for t in select * from (values ('atividades', 'atividade'), ('atividade_comentarios', 'comentario'), ('eventos', 'evento'), ('email_rascunhos', 'rascunho'), ('solicitacao_eventos', 'solicitacao'),
      ('feed_itens', 'feed'), ('reuniao_faltas', 'falta'), ('treinamentos', 'treinamento'), ('studio_publicacoes', 'publicacao')) x(tab, tipo) loop
    if to_regclass('public.' || t.tab) is null then continue; end if;
    execute format('drop trigger if exists agente_anotar on public.%I', t.tab);
    execute format('create trigger agente_anotar after insert or update on public.%I for each row execute function public.agente_anotar(%L)', t.tab, t.tipo);
  end loop;
end $$;
create or replace function public.agente_entregas(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); a agentes_ia; v_lim integer := least(greatest(coalesce(nullif(p ->> 'limite', '')::integer, 50), 1), 200);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into a from agentes_ia where id::text = p ->> 'id' and dono = public.portal_registro_atual();
  if a.id is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'total', (select count(*) from agente_feitos where agente_id = a.id),
    'entregas', coalesce((select jsonb_agg(jsonb_build_object('tipo', f.tipo, 'acao', f.acao, 'titulo', f.titulo, 'href', f.href, 'em', f.em) order by f.em desc) from (select * from agente_feitos where agente_id = a.id order by em desc limit v_lim) f), '[]'::jsonb));
end $$;

-- 7. a tela: cada um cria e edita os seus ----------------------------------------------------------
create or replace function public.agente_salvar(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_eu integer := public.portal_registro_atual(); a agentes_ia; v_novo boolean := nullif(p ->> 'id', '') is null; v_n text; v_p text; v_i text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_eu is null then return jsonb_build_object('status', 'sem_ficha'); end if;
  if not v_novo then
    select * into a from agentes_ia where id::text = p ->> 'id' for update;
    if not found or not public.agente_vejo(a) then return jsonb_build_object('status', 'nao_encontrado'); end if;
    -- as instruções chegam ao assistente da pessoa: ninguém escreve no lugar dela
    if a.dono is distinct from v_eu then return jsonb_build_object('status', 'sem_permissao'); end if;
    if a.situacao = 'revogado' then return jsonb_build_object('status', 'encerrado'); end if;
  end if;
  v_n := btrim(coalesce(p ->> 'nome', a.nome, '')); v_p := btrim(coalesce(p ->> 'para_que', a.para_que, '')); v_i := nullif(btrim(coalesce(p ->> 'instrucoes', a.instrucoes, '')), '');
  if length(v_n) not between 2 and 60 then return jsonb_build_object('status', 'invalido', 'campo', 'nome'); end if;
  if v_novo or a.chave is not null then
    if length(v_p) not between 3 and 200 then return jsonb_build_object('status', 'invalido', 'campo', 'para_que'); end if;
    if length(v_i) > 4000 then return jsonb_build_object('status', 'invalido', 'campo', 'instrucoes'); end if;
    -- dois com o mesmo nome assinariam igual
    if exists (select 1 from agentes_ia where dono = v_eu and situacao <> 'revogado' and lower(nome) = lower(v_n) and id is distinct from a.id) then return jsonb_build_object('status', 'invalido', 'campo', 'nome', 'motivo', 'Você já tem um agente com este nome.'); end if;
  end if;
  if v_novo then
    if (select count(*) from agentes_ia where dono = v_eu and situacao <> 'revogado') >= 20 then return jsonb_build_object('status', 'invalido', 'campo', 'nome', 'motivo', 'São até 20 agentes por pessoa. Revogue um antes.'); end if;
    -- sem conexão, não vence: o prazo começa quando a pessoa conecta
    insert into agentes_ia (nome, dono, para_que, instrucoes, chave, vence_em, criado_por) values (v_n, v_eu, v_p, v_i, public.agente_chave_nova(v_n), now() + interval '100 years', v_eu) returning * into a;
  else
    update agentes_ia set nome = v_n, para_que = case when chave is null then para_que else v_p end, instrucoes = case when chave is null then null else v_i end, mudou_em = now() where id = a.id returning * into a;
  end if;
  perform public.registrar_ato('agente', case when v_novo then 'registrou' else 'mudou' end, a.nome || case when v_novo then ' foi criado' else ' mudou' end, a.dono, null, null, jsonb_build_object('agente_id', a.id, 'depois', jsonb_build_object('nome', a.nome, 'para_que', a.para_que)));
  return jsonb_build_object('status', 'ok', 'id', a.id, 'chave', a.chave);
end $$;

create or replace function public.agentes_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_eu integer := public.portal_registro_atual(); v_cuida boolean; v_hum boolean := public.ato_humano();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  return jsonb_build_object('status', 'ok',
    'agentes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nome', a.nome, 'dono', public.pessoa_json(a.dono), 'para_que', a.para_que, 'escopos', to_jsonb(a.escopos), 'conector', a.conector, 'conector_id', a.conector_id, 'chave', a.chave, 'instrucoes', case when a.dono = v_eu then a.instrucoes end, 'situacao', s.s, 'motivo', a.motivo,
        'ultimo_uso', public.agente_uso(a), 'vence_em', a.vence_em, 'posso', jsonb_build_object('editar', v_hum and s.s <> 'revogado' and a.dono = v_eu, 'entregas', v_hum and a.dono = v_eu, 'suspender', v_hum and s.s = 'ativo', 'reativar', v_hum and s.s = 'suspenso' and (v_cuida or not a.corte_geral), 'revogar', v_hum and s.s <> 'revogado'))
        order by array_position(array['ativo', 'suspenso', 'vencido', 'revogado'], s.s), a.nome) from agentes_ia a, lateral (select public.agente_situacao_hoje(a) as s) s where public.agente_vejo(a)), '[]'::jsonb),
    'sem_cadastro', case when v_cuida then coalesce((select jsonb_agg(jsonb_build_object('conector_id', x.conector_id, 'conector', public.conector_nome(x.conector_id), 'pessoas', x.n) order by x.n desc)
        from (select s.conector_id, count(distinct s.conta) as n from public.sessoes_de() s left join perfis p on p.id = s.conta where s.conector_id is not null and p.registro is null group by 1) x), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- o uso e o registro do agente, por todas as conexões que ele já teve
create or replace function public.agente_uso(a public.agentes_ia)
returns timestamptz language sql stable security definer set search_path = public as $$
  select greatest((select max(e.criado_em) from registro_eventos e where e.autor = a.dono and e.conector_id in (select c.conector_id from agente_conexoes c where c.agente_id = a.id)),
    (select max(e.criado_em) from solicitacao_eventos e where e.autor = a.dono and e.conector_id in (select c.conector_id from agente_conexoes c where c.agente_id = a.id)),
    (select max(f.em) from agente_feitos f where f.agente_id = a.id),
    (select max(s.vista_em) from perfis p, lateral public.sessoes_de(p.id) s where p.registro = a.dono and s.conector_id = a.conector_id))
$$;
do $$ declare v text; begin
  if to_regprocedure('public.registro_buscar(jsonb)') is null then return; end if;
  v := pg_get_functiondef('public.registro_buscar(jsonb)'::regprocedure);
  if v like '%agente_conexoes%' then return; end if;
  if (length(v) - length(replace(v, 'e.conector_id = v_ag.conector_id', ''))) / length('e.conector_id = v_ag.conector_id') <> 2 then raise exception 'registro_buscar mudou: confira o filtro por agente antes de aplicar.'; end if;
  execute replace(v, 'e.conector_id = v_ag.conector_id', 'e.conector_id in (select c.conector_id from agente_conexoes c where c.agente_id = v_ag.id)');
end $$;

-- 8. quem chama o quê ---------------------------------------------------------------------------
revoke execute on function public.conector_registrar(text), public.agente_ligar(uuid, text), public.agente_chave_nova(text), public.conector_agente(), public.agente_anotar(), public.agente_uso(public.agentes_ia), public.conector_barrado(uuid, text) from public, anon, authenticated;
revoke execute on function public.conector_estado(text), public.conector_pedido(text), public.agente_entregas(jsonb) from public, anon;
grant execute on function public.conector_estado(text), public.conector_pedido(text), public.agente_entregas(jsonb) to authenticated;

insert into public.migracoes (id, descricao) values ('3.3.0_agentes_com_nome',
  'SOMA 3.3.0: cada pessoa cria os seus agentes, com nome, instruções e endereço próprios, e vê o que cada um fez')
on conflict (id) do nothing;
