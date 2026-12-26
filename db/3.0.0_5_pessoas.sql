-- ============================================================
-- SOMA 3.0.0 (5 de 8): AS PESSOAS
--
-- Chegar, mudar e sair eram três listas na cabeça de alguém. Agora são
-- jornadas: passos com dono e prazo, e os que o banco consegue conferir
-- sozinho ele confere (a conta existe, o termo foi assinado, ninguém mais
-- responde a quem saiu).
--
--   . DIRETÓRIO e a página de cada pessoa. Acessos, pedidos e contas só
--     para ela, quem a lidera e quem cuida.
--   . CONTAS LÁ FORA: o usuário do GitHub a pessoa diz; o do Google, só o
--     Pessoal. Duas pessoas não dizem o mesmo.
--   . SUBSTITUTO: quem decide no lugar de quem está fora.
--   . SAÍDA: agora ou no fim do dia marcado. O banco tira tudo de uma vez
--     (o gatilho da parte 3), e a jornada não conclui enquanto um sistema,
--     um agente ou um liderado estiver no nome de quem saiu. Quando a
--     ficha muda por outro caminho, a jornada abre sozinha.
--
-- Pré-requisito: 3.0.0_4. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regclass('public.revisao_itens') is null then raise exception using message = 'Falta aplicar a db/3.0.0_4_perfis_e_revisoes.sql antes desta migração.'; end if;
  if to_regclass('public.cofre_credenciais') is null then raise exception using message = 'Falta aplicar a 27.0 (db/v27_cofre.sql) antes desta migração.'; end if;
  if to_regclass('public.patrimonio_itens') is null then raise exception using message = 'Falta aplicar as migrações do Patrimônio antes desta.'; end if;
end $$;
set check_function_bodies = off;

-- ============================================================
-- 1. AS CONTAS LÁ FORA E O SUBSTITUTO
-- ============================================================
create table if not exists public.contas_externas (
  registro       integer not null references public.membros(registro) on delete cascade,
  provedor       text not null check (provedor in ('github', 'google')),
  identificador  text not null,
  verificada_em  timestamptz,        -- quando o Pessoal escreveu, ou quando a provisão achou a conta
  atualizada_em  timestamptz not null default now(),
  atualizada_por integer references public.membros(registro) on delete set null,
  primary key (registro, provedor)
);
create unique index if not exists contas_externas_uma on public.contas_externas (provedor, lower(identificador));
comment on table public.contas_externas is 'Quem a pessoa é em cada provedor (3.0.0). Sem isto não há como liberar nem retirar de verdade.';
-- o e-mail da NRO já é a conta do Google
insert into public.contas_externas (registro, provedor, identificador, verificada_em)
select distinct on (lower(btrim(email_nro))) registro, 'google', lower(btrim(email_nro)), now() from public.membros
 where email_nro ~* '^[^@\s]+@neurodynamics\.dev$' and public.membro_na_equipe(status) order by lower(btrim(email_nro)), registro
on conflict do nothing;

create or replace function public.conta_externa_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_eu integer := public.portal_registro_atual(); v_reg integer := coalesce(nullif(p ->> 'registro', '')::integer, v_eu); v_prov text := p ->> 'provedor'; v_id text := btrim(coalesce(p ->> 'identificador', '')); v_cuida boolean; v_era text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  if v_reg is distinct from v_eu and not v_cuida then return jsonb_build_object('status', 'sem_permissao'); end if;
  if coalesce(v_prov, '') not in ('github', 'google') then return jsonb_build_object('status', 'invalido', 'campo', 'provedor'); end if;
  if v_prov = 'google' and not v_cuida then return jsonb_build_object('status', 'sem_permissao'); end if;
  if not exists (select 1 from membros where registro = v_reg) then return jsonb_build_object('status', 'invalido', 'campo', 'registro'); end if;
  v_id := regexp_replace(v_id, '^(https?://github\.com/|@)', '', 'i');
  if v_prov = 'github' and v_id !~* '^[a-z0-9]([a-z0-9-]{0,37}[a-z0-9])?$' then return jsonb_build_object('status', 'invalido', 'campo', 'identificador', 'motivo', 'Escreva só o usuário, como aparece no endereço do seu perfil.'); end if;
  if v_prov = 'google' and v_id !~* '^[^@\s]+@[^@\s]+\.[a-z]+$' then return jsonb_build_object('status', 'invalido', 'campo', 'identificador'); end if;
  if v_prov = 'google' then v_id := lower(v_id); end if;
  if exists (select 1 from contas_externas where provedor = v_prov and lower(identificador) = lower(v_id) and registro <> v_reg) then
    return jsonb_build_object('status', 'invalido', 'campo', 'identificador', 'motivo', 'Essa conta já está no nome de outra pessoa.'); end if;
  select identificador into v_era from contas_externas where registro = v_reg and provedor = v_prov;
  insert into contas_externas (registro, provedor, identificador, verificada_em, atualizada_por) values (v_reg, v_prov, v_id, case when v_cuida and v_reg is distinct from v_eu then now() end, v_eu)
  on conflict (registro, provedor) do update set identificador = excluded.identificador, atualizada_em = now(), atualizada_por = excluded.atualizada_por,
    verificada_em = case when lower(contas_externas.identificador) = lower(excluded.identificador) then coalesce(contas_externas.verificada_em, excluded.verificada_em) else excluded.verificada_em end;
  if v_era is distinct from v_id then
    perform public.registrar_ato('conta', 'mudou', format('%s de %s: %s', initcap(v_prov), public.membro_nome(v_reg), v_id), v_reg, null, null, jsonb_strip_nulls(jsonb_build_object('antes', case when v_era is not null then jsonb_build_object('identificador', v_era) end, 'depois', jsonb_build_object('identificador', v_id))));
    -- trocar de conta com acesso ativo: quem cuida precisa saber, porque a conta velha continua lá dentro
    if v_era is not null then
      perform public.notificar(array(select distinct x from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id, unnest(public.sistema_liberam(a.item_id, v_reg)) x
          where a.registro = v_reg and a.situacao = 'ativo' and i.provisao = v_prov), 'pessoal_acesso', public.membro_nome(v_reg) || ' trocou de conta', format('Era %s, agora é %s. Confira quem está no sistema.', v_era, v_id), '#/acessos'); end if;
  end if;
  return jsonb_build_object('status', 'ok', 'identificador', v_id);
end $$;

create or replace function public.substituto_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_eu integer := public.portal_registro_atual(); v_reg integer := nullif(p ->> 'registro', '')::integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_eu is null then return jsonb_build_object('status', 'sem_ficha'); end if;
  if v_reg is not null and (v_reg = v_eu or not exists (select 1 from membros where registro = v_reg and public.membro_na_equipe(status))) then return jsonb_build_object('status', 'invalido', 'campo', 'registro'); end if;
  update membros set substituto_registro = v_reg where registro = v_eu and substituto_registro is distinct from v_reg;
  if found then
    perform public.registrar_ato('conta', 'mudou', case when v_reg is null then public.membro_nome(v_eu) || ' ficou sem substituto' else format('%s decide no lugar de %s quando ele estiver fora', public.membro_nome(v_reg), public.membro_nome(v_eu)) end, v_eu, null, null, jsonb_build_object('substituto', v_reg));
    perform public.notificar(array[v_reg], 'pessoal_acesso', 'Você é substituto de ' || public.membro_nome(v_eu), 'Quando ele estiver fora, os pedidos dele chegam a você.', '#/caixa'); end if;
  return jsonb_build_object('status', 'ok', 'substituto', public.pessoa_json(v_reg));
end $$;

-- ============================================================
-- 2. O DIRETÓRIO E A PÁGINA DA PESSOA
-- ============================================================
create or replace function public.diretorio(p jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_sit text := coalesce(nullif(p ->> 'situacao', ''), 'equipe'); v_q text := public.texto_norm(btrim(p ->> 'busca')); v_g text := nullif(p ->> 'grupo', ''); v_nomes text[];
  v_lim integer := least(greatest(coalesce(nullif(p ->> 'limite', '')::integer, 60), 1), 1000); v_pula integer := greatest(coalesce(nullif(p ->> 'pular', '')::integer, 0), 0); r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() and (v_sit in ('fora', 'todos') or (v_sit <> 'equipe' and not public.membro_na_equipe(v_sit))) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_g is not null then v_nomes := array(select nome from grupos where nome = v_g or id::text = v_g); end if;
  with todos as materialized (select m.* from membros m where case v_sit when 'equipe' then public.membro_na_equipe(m.status) when 'fora' then not public.membro_na_equipe(m.status) when 'todos' then true else m.status = v_sit end),
       achados as materialized (select t.registro, t.nome from todos t where (v_nomes is null or t.grupos && v_nomes)
         and (v_q = '' or public.texto_norm(concat_ws(' ', t.nome, t.cargo, t.departamento, array_to_string(t.grupos, ' '))) like '%' || replace(replace(v_q, '%', ''), '_', '\_') || '%')),
       pagina as (select a.registro from achados a order by a.nome, a.registro limit v_lim offset v_pula)
  select jsonb_build_object('status', 'ok', 'total', (select count(*) from achados),
    'pessoas', coalesce((select jsonb_agg(jsonb_build_object('registro', m.registro, 'nome', m.nome, 'cargo', m.cargo, 'foto_url', m.foto_url, 'departamento', m.departamento, 'situacao', coalesce(m.status, 'Ativo'), 'grupos', to_jsonb(coalesce(m.grupos, '{}')),
        'gestor', case when g.registro is not null then jsonb_build_object('registro', g.registro, 'nome', g.nome, 'cargo', g.cargo, 'foto_url', g.foto_url) end, 'email_nro', m.email_nro) order by m.nome, m.registro)
        from pagina x join membros m on m.registro = x.registro left join membros g on g.registro = m.gestor_registro), '[]'::jsonb),
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome, 'n', c.n) order by g.ordem, g.nome)
        from (select u as nome, count(*) as n from todos t, unnest(t.grupos) u group by u) c join grupos g on g.nome = c.nome and g.ativo), '[]'::jsonb)) into r;
  return r;
end $$;

create or replace function public.pessoa_ver(p_registro integer)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_eu integer := public.portal_registro_atual(); m membros; v_cuida boolean; v_meu boolean; v_va boolean; pf perfis; v_ac jsonb; v_papel text := public.papel_atual(); v_hum boolean := public.ato_humano();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  select * into m from membros where registro = p_registro;
  if not found or not (public.membro_na_equipe(m.status) or v_cuida) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_meu := coalesce(m.registro = v_eu, false); v_va := v_meu or v_cuida or coalesce(m.gestor_registro = v_eu, false);
  select * into pf from perfis where registro = m.registro order by email limit 1;
  if v_va then v_ac := public.acessos_de(m.registro); end if;
  return jsonb_build_object('status', 'ok',
    'pessoa', public.pessoa_json(m.registro) || jsonb_build_object('departamento', m.departamento, 'situacao', coalesce(m.status, 'Ativo'), 'email_nro', m.email_nro, 'na_equipe_desde', m.data_ingresso,
      'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', x) order by g.ordem nulls last, x) from unnest(m.grupos) x left join grupos g on g.nome = x), '[]'::jsonb), 'gestor', public.pessoa_json(m.gestor_registro),
      'liderados', public.pessoas_json(array(select z.registro from membros z where z.gestor_registro = m.registro and public.membro_na_equipe(z.status))), 'substituto', public.pessoa_json(m.substituto_registro)),
    'conta', case when v_meu or v_cuida then jsonb_build_object('tem', pf.id is not null, 'conta', case when v_cuida then pf.id end, 'email', pf.email, 'papel', case when pf.id is not null then public.conta_papeis(pf.id) -> 0 ->> 'papel' end, 'bloqueada', pf.id is not null and public.conta_fechada(pf.id)) end,
    'contas_externas', case when v_va then coalesce((select jsonb_agg(jsonb_build_object('provedor', c.provedor, 'identificador', c.identificador, 'verificada', c.verificada_em is not null) order by c.provedor) from contas_externas c where c.registro = m.registro), '[]'::jsonb) end,
    'acessos', v_ac -> 'acessos', 'pelo_grupo', v_ac -> 'pelo_grupo',
    'pedidos', case when v_va then coalesce((select jsonb_agg(public.pedido_resumo(s, v_eu, v_papel, v_hum) order by s.criado_em desc) from (
        select id from portal_solicitacoes where coalesce(para_registro, registro) = m.registro and (v_cuida or v_meu or servico = 'acesso') order by criado_em desc limit 10) x join portal_solicitacoes s on s.id = x.id), '[]'::jsonb) end,
    'jornadas', case when v_va then coalesce((select jsonb_agg(public.jornada_linha(j) order by j.criado_em desc) from jornadas j where j.registro = m.registro and public.jornada_pode(j)), '[]'::jsonb) end,
    'posso', jsonb_build_object('ver_acessos', v_va, 'conceder', v_hum and not v_meu and (v_cuida or exists (select 1 from itens_de_acesso i where v_eu = any(public.sistema_donos(i.id)))),
      'jornada', v_hum and v_cuida and not v_meu, 'convidar', v_hum and v_cuida and pf.id is null and public.membro_na_equipe(m.status)));
end $$;

-- ============================================================
-- 3. AS JORNADAS
-- ============================================================
create table if not exists public.jornadas (
  id           uuid primary key default gen_random_uuid(),
  tipo         text not null check (tipo in ('entrada', 'mudanca', 'saida')),
  registro     integer not null references public.membros(registro) on delete cascade,
  data         date not null,
  quando       text not null default 'agora' check (quando in ('agora', 'fim_do_dia')),
  estado       text not null default 'aberta' check (estado in ('marcada', 'aberta', 'concluida', 'cancelada')),
  status_final text check (status_final is null or status_final in ('Desligado', 'Egresso', 'Sob demanda')),
  dados        jsonb not null default '{}'::jsonb,     -- os grupos de antes, para quem precisar refazer
  automatica   boolean not null default false,
  criado_por   integer references public.membros(registro) on delete set null,
  criado_em    timestamptz not null default now(),
  executada_em timestamptz,                            -- a saída já tirou tudo
  encerrada_em timestamptz
);
create unique index if not exists jornadas_uma on public.jornadas (registro, tipo) where estado in ('marcada', 'aberta');
create index if not exists jornadas_andando on public.jornadas (estado) where estado in ('marcada', 'aberta');
create table if not exists public.jornada_passos (
  jornada_id uuid not null references public.jornadas(id) on delete cascade,
  chave      text not null,
  ordem      integer not null,
  fase       text not null,
  nome       text not null,
  detalhe    text,
  quem       text not null check (quem in ('pessoal', 'pessoa', 'gestor')),   -- resolvido na hora: quem sai do Pessoal não leva o passo
  automatico boolean not null default false,
  vence_em   timestamptz,
  href       text,
  dados      jsonb not null default '{}'::jsonb,
  feito_em   timestamptz,
  feito_por  integer references public.membros(registro) on delete set null,
  nota       text,
  primary key (jornada_id, chave)
);

create or replace function public.jornada_quem(p_reg integer, p_quem text)
returns integer[] language plpgsql stable security definer set search_path = public as $$
declare v integer[];
begin
  if p_quem = 'pessoa' then return array[p_reg]; end if;
  if p_quem = 'gestor' then
    v := public.quem_pode_hoje(array(select gestor_registro from membros where registro = p_reg), array[p_reg]);
    if v <> '{}' then return v; end if; end if;
  return public.sistema_liberam(null, p_reg);
end $$;
-- Quem vê: quem cuida, quem tem passo, quem lidera; a própria pessoa, menos na saída.
create or replace function public.jornada_pode(j public.jornadas)
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_cuidador() or coalesce((j.tipo <> 'saida' and j.registro = public.portal_registro_atual())
      or exists (select 1 from membros where registro = j.registro and gestor_registro = public.portal_registro_atual())
      or exists (select 1 from jornada_passos x where x.jornada_id = j.id and (x.feito_por = public.portal_registro_atual() or (x.quem <> 'pessoa' and public.portal_registro_atual() = any(public.jornada_quem(j.registro, x.quem))))), false)
$$;
create or replace function public.jornada_linha(j public.jornadas)
returns jsonb language sql stable security definer set search_path = public as $$
  with p as materialized (select x.*, public.jornada_quem(j.registro, x.quem) as pessoas from jornada_passos x where x.jornada_id = j.id)
  select jsonb_build_object('id', j.id, 'tipo', j.tipo, 'pessoa', public.pessoa_json(j.registro), 'data', j.data, 'quando', j.quando, 'estado', j.estado, 'criado_em', j.criado_em,
    'total', (select count(*) from p), 'feitos', (select count(*) from p where feito_em is not null), 'atrasados', (select count(*) from p where feito_em is null and vence_em < now() and j.estado in ('aberta', 'marcada')),
    'meus', (select count(*) from p where feito_em is null and public.portal_registro_atual() = any(pessoas)),
    'proximo', (select jsonb_build_object('chave', chave, 'nome', nome, 'vence_em', vence_em, 'pessoas', public.pessoas_json(pessoas)) from p where feito_em is null order by ordem limit 1))
$$;

create or replace function public.lista_nomes(p text[], p_max integer default 6)
returns text language sql immutable as $$
  select array_to_string(p[1:p_max], ', ') || case when cardinality(p) > p_max then format(' e mais %s', cardinality(p) - p_max) else '' end
$$;
-- O que o banco sabe de cada passo: feito (sim, não ou "só uma pessoa
-- sabe"), e o detalhe para mostrar.
create or replace function public.jornada_fato(j public.jornadas, p_chave text)
returns table (feito boolean, detalhe text) language plpgsql stable security definer set search_path = public as $$
declare v_l text[]; n integer; v_c text;
begin
  case p_chave
    when 'conta' then
      if j.tipo = 'saida' then feito := j.executada_em is not null;
      else feito := exists (select 1 from perfis where registro = j.registro); end if;
    when 'google' then feito := nullif(exists (select 1 from contas_externas where registro = j.registro and provedor = 'google'), false);
    when 'termo' then
      v_c := public.termo_campanha_atual();
      feito := case when v_c is null then true else public.termo_situacao(j.registro, v_c) in ('enviado', 'conferido') end;
    when 'perfil' then
      v_l := array(select i.nome from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id where a.registro = j.registro and a.origem = 'perfil' and a.situacao = 'preparando' order by 1);
      feito := v_l = '{}'; detalhe := case when v_l <> '{}' then 'Falta liberar: ' || public.lista_nomes(v_l) end;
    when 'treinamentos' then
      v_l := array(select t.titulo from public.treinamentos_de(j.registro) t where t.obrigatorio and t.situacao is distinct from 'concluido' order by 1);
      feito := v_l = '{}'; detalhe := case when v_l <> '{}' then public.lista_nomes(v_l, 3) end;
    when 'grupo' then feito := nullif((select to_jsonb(coalesce(grupos, '{}')) is distinct from j.dados -> 'grupos' from membros where registro = j.registro), false);
    when 'revisao' then
      feito := case when exists (select 1 from revisoes_acesso where registro = j.registro and automatica and estado = 'aberta') then false
                    when exists (select 1 from jornada_passos where jornada_id = j.id and chave = 'grupo' and feito_em is not null) then true else false end;
    when 'sistemas' then
      v_l := array(select nome from itens_de_acesso where dono_registro = j.registro and coalesce(ativo, true) order by nome);
      feito := v_l = '{}'; detalhe := case when v_l = '{}' then 'Nenhum sistema' else public.lista_nomes(v_l) end;
    when 'agentes' then
      v_l := array(select nome from agentes_ia where dono = j.registro and situacao in ('ativo', 'suspenso') order by nome);
      feito := v_l = '{}'; detalhe := case when v_l = '{}' then 'Nenhum agente' else public.lista_nomes(v_l) end;
    when 'liderados' then
      v_l := array(select nome from membros where gestor_registro = j.registro and public.membro_na_equipe(status) order by nome);
      feito := v_l = '{}'; detalhe := case when v_l = '{}' then 'Ninguém' else public.lista_nomes(v_l) end;
    when 'atividades' then
      select count(*) into n from atividades where responsavel = j.registro and status <> 'concluida' and not coalesce(arquivada, false);
      feito := nullif(n = 0, false); detalhe := case n when 0 then 'Nenhuma aberta' when 1 then 'Um cartão aberto' else n || ' cartões abertos' end;
    when 'revogar' then
      v_l := array(select i.nome from acessos_concedidos a join itens_de_acesso i on i.id = a.item_id where a.registro = j.registro and a.situacao in ('preparando', 'ativo', 'suspenso', 'retirando') order by 1);
      feito := j.executada_em is not null and v_l = '{}'; detalhe := case when v_l = '{}' then 'Nenhum acesso por tirar' when j.executada_em is not null then 'Falta tirar: ' || public.lista_nomes(v_l) else public.lista_nomes(v_l) end;
    when 'cofre' then
      select count(*) into n from cofre_credenciais c where c.ativo and (j.registro = any(c.responsaveis)
        or exists (select 1 from cofre_log l where l.credencial_id = c.id and l.registro = j.registro and l.acao in ('viu_senha', 'copiou_senha') and l.criado_em > coalesce(c.trocada_em, c.criado_em)));
      feito := nullif(n = 0, false); detalhe := case n when 0 then 'Nenhuma senha' when 1 then 'Uma senha' else n || ' senhas' end;
    when 'patrimonio' then
      v_l := array(select descricao from patrimonio_itens where responsavel_registro = j.registro and estado in ('ativo', 'manutencao', 'pendente') order by descricao);
      feito := nullif(v_l = '{}', false); detalhe := case when v_l = '{}' then 'Nenhum bem no nome' else public.lista_nomes(v_l, 4) end;
    else feito := null;
  end case;
  return next;
end $$;

-- Marca o que já aconteceu e encerra a jornada que não tem mais o que fazer.
create or replace function public.jornada_conferir(p_id uuid)
returns public.jornadas language plpgsql volatile security definer set search_path = public as $$
declare j jornadas; x record; f record;
begin
  select * into j from jornadas where id = p_id for update;
  if j.estado not in ('aberta', 'marcada') then return j; end if;
  for x in select chave, detalhe from jornada_passos where jornada_id = j.id and feito_em is null order by ordem loop
    select * into f from public.jornada_fato(j, x.chave);
    if coalesce(f.feito, false) or f.detalhe is distinct from x.detalhe then
      update jornada_passos set detalhe = coalesce(f.detalhe, case when f.feito then detalhe end), feito_em = case when f.feito then now() end where jornada_id = j.id and chave = x.chave; end if;
  end loop;
  if j.estado = 'aberta' and not exists (select 1 from jornada_passos where jornada_id = j.id and feito_em is null) then
    update jornadas set estado = 'concluida', encerrada_em = now() where id = j.id returning * into j;
    perform public.registrar_ato('jornada', 'concluiu', format('%s de %s concluída', public.jornada_nome(j.tipo), public.membro_nome(j.registro)), j.registro, null, null, jsonb_build_object('jornada_id', j.id));
  end if;
  return j;
end $$;
create or replace function public.jornada_nome(p_tipo text)
returns text language sql immutable as $$ select case p_tipo when 'entrada' then 'Chegada' when 'mudanca' then 'Mudança' else 'Saída' end $$;

create or replace function public.jornada_montar(j public.jornadas)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v_ini timestamptz := greatest(now(), (j.data::timestamp + interval '9 hours') at time zone 'America/Sao_Paulo');
begin
  insert into jornada_passos (jornada_id, ordem, fase, chave, nome, quem, automatico, href, vence_em)
  select j.id, x.o, x.fase, x.chave, x.nome, x.quem, x.auto, x.href, public.horas_uteis(v_ini, x.h) from (values
    ('entrada', 1, 'Conta', 'conta', 'Criar a conta e enviar o convite', 'pessoal', true, '#/acessos/contas', 24),
    ('entrada', 2, 'Conta', 'google', 'E-mail da NRO', 'pessoal', false, null, 24),
    ('entrada', 3, 'Conta', 'termo', 'Assinar o termo de confidencialidade', 'pessoa', false, '#/conta/termo', 72),
    ('entrada', 4, 'Equipe', 'perfil', 'Abrir os acessos do perfil', 'pessoal', true, null, 48),
    ('entrada', 5, 'Equipe', 'treinamentos', 'Fazer os treinamentos obrigatórios', 'pessoa', false, '#/treinamentos', 240),
    ('entrada', 6, 'Equipe', 'conversa', 'Primeira conversa com o gestor', 'gestor', false, null, 120),
    ('mudanca', 1, 'Grupo', 'grupo', 'Mudar de grupo', 'pessoal', false, null, 48),
    ('mudanca', 2, 'Acessos', 'revisao', 'Conferir o que foi pedido no grupo antigo', 'pessoal', false, '#/acessos/revisoes', 168),
    ('mudanca', 3, 'Equipe', 'conversa', 'Conversa com o gestor novo', 'gestor', false, null, 120),
    ('saida', 1, 'Passar adiante', 'sistemas', 'Dizer quem cuida dos sistemas', 'pessoal', false, '#/acessos/sistemas', 24),
    ('saida', 2, 'Passar adiante', 'agentes', 'Dizer quem responde pelos agentes', 'pessoal', false, '#/acessos/agentes', 24),
    ('saida', 3, 'Passar adiante', 'liderados', 'Dizer quem lidera a equipe', 'pessoal', false, '#/pessoas', 24),
    ('saida', 4, 'Passar adiante', 'atividades', 'Passar as atividades abertas', 'gestor', false, '#/atividades', 48),
    ('saida', 5, 'Acessos', 'revogar', 'Retirar todos os acessos', 'pessoal', true, null, 24),
    ('saida', 6, 'Acessos', 'cofre', 'Trocar as senhas conhecidas', 'pessoal', false, '#/acessos/cofre', 24),
    ('saida', 7, 'Bens', 'patrimonio', 'Receber os bens', 'pessoal', false, '#/patrimonio', 72),
    ('saida', 8, 'Fechar', 'conta', 'Encerrar as sessões e os avisos', 'pessoal', true, null, 24)) x(tipo, o, fase, chave, nome, quem, auto, href, h) where x.tipo = j.tipo
  on conflict do nothing;
end $$;
-- Avisa só quem ficou com passo, e nunca o porquê.
create or replace function public.jornada_avisar(j public.jornadas)
returns void language sql volatile security definer set search_path = public as $$
  select public.notificar((select array_agg(distinct q) from jornada_passos x, unnest(public.jornada_quem(j.registro, x.quem)) q where x.jornada_id = j.id and x.feito_em is null and (j.tipo <> 'saida' or q <> j.registro)),
    'pessoal_acesso', case j.tipo when 'entrada' then 'Chegada de ' when 'mudanca' then 'Mudança de ' else 'Transição de ' end || public.membro_nome(j.registro), 'Há passos com você.', '#/pessoas/entrada/' || j.id)
   where j.estado in ('aberta', 'marcada')
$$;

-- A saída, de verdade: a ficha muda, e o gatilho tira acessos, pedidos,
-- sessões, avisos e agentes. "Fim do dia" é 23h59 do dia, em Brasília.
create or replace function public.saida_momento(j public.jornadas)
returns timestamptz language sql stable as $$ select ((j.data + case when j.quando = 'fim_do_dia' then 1 else 0 end)::timestamp) at time zone 'America/Sao_Paulo' $$;
create or replace function public.saida_executar(p_id uuid)
returns public.jornadas language plpgsql volatile security definer set search_path = public as $$
declare j jornadas; v_era jsonb;
begin
  select * into j from jornadas where id = p_id and tipo = 'saida' and executada_em is null and estado in ('marcada', 'aberta') for update;
  if not found then return j; end if;
  select jsonb_build_object('grupos', to_jsonb(coalesce(grupos, '{}')), 'status', status) into v_era from membros where registro = j.registro;
  update jornadas set estado = 'aberta', executada_em = now(), dados = dados || v_era where id = j.id;
  update membros set status = j.status_final, grupos = '{}' where registro = j.registro;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'membros' and column_name = 'data_desligamento') then
    execute 'update public.membros set data_desligamento = $2 where registro = $1 and data_desligamento is null' using j.registro, j.data; end if;
  update jornadas set estado = 'cancelada', encerrada_em = now() where registro = j.registro and tipo <> 'saida' and estado in ('marcada', 'aberta');
  return public.jornada_conferir(j.id);
end $$;
-- A ficha mudou sem jornada (dispensa, planilha, edição): abre uma, já executada.
create or replace function public.saida_acompanhar(p_reg integer, p_status text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare j jornadas;
begin
  if exists (select 1 from jornadas where registro = p_reg and tipo = 'saida' and executada_em is not null and estado = 'aberta') then return; end if;
  update jornadas set estado = 'aberta', executada_em = now(), status_final = case when p_status in ('Desligado', 'Egresso', 'Sob demanda') then p_status else status_final end
   where registro = p_reg and tipo = 'saida' and estado = 'marcada' returning * into j;
  if j.id is null then
    insert into jornadas (tipo, registro, data, estado, status_final, automatica, criado_por, executada_em, dados)
    select 'saida', p_reg, (now() at time zone 'America/Sao_Paulo')::date, 'aberta', case when p_status in ('Desligado', 'Egresso', 'Sob demanda') then p_status end, true, public.portal_registro_atual(), now(), jsonb_build_object('grupos', to_jsonb(coalesce(m.grupos, '{}')))
      from membros m where m.registro = p_reg returning * into j;
    perform public.jornada_montar(j);
  end if;
  j := public.jornada_conferir(j.id);
  perform public.jornada_avisar(j);
end $$;

create or replace function public.jornada_abrir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true, true); v_eu integer := public.portal_registro_atual(); v_tipo text := p ->> 'tipo'; m membros; j jornadas; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_data date; v_quando text := coalesce(nullif(p ->> 'quando', ''), 'agora'); v_final text; v_id uuid;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if coalesce(v_tipo, '') not in ('entrada', 'mudanca', 'saida') then return jsonb_build_object('status', 'invalido', 'campo', 'tipo'); end if;
  if v_quando not in ('agora', 'fim_do_dia') then return jsonb_build_object('status', 'invalido', 'campo', 'quando'); end if;
  select * into m from membros where registro = nullif(p ->> 'registro', '')::integer;
  if not found or (v_tipo <> 'saida' and not public.membro_na_equipe(m.status)) then return jsonb_build_object('status', 'invalido', 'campo', 'registro'); end if;
  v_data := greatest(coalesce(nullif(p ->> 'data', '')::date, v_hoje), v_hoje);
  if v_data > v_hoje + 366 then return jsonb_build_object('status', 'invalido', 'campo', 'data'); end if;
  if v_tipo = 'saida' then
    if m.registro = v_eu then return jsonb_build_object('status', 'proprio'); end if;
    v_final := coalesce(nullif(p ->> 'status_final', ''), 'Desligado');
    if v_final not in ('Desligado', 'Egresso', 'Sob demanda') then return jsonb_build_object('status', 'invalido', 'campo', 'status_final'); end if;
    if exists (select 1 from perfis x where x.registro = m.registro and x.papel = 'admin') then
      if public.admin_unico((select x.id from perfis x where x.registro = m.registro and x.papel = 'admin' limit 1)) then return jsonb_build_object('status', 'ultimo_admin'); end if;
      if public.papel_atual() <> 'admin' then return jsonb_build_object('status', 'sem_permissao'); end if;
    end if;
  end if;
  select id into v_id from jornadas where registro = m.registro and tipo = v_tipo and estado in ('marcada', 'aberta');
  if v_id is not null then return jsonb_build_object('status', 'ja_pedido', 'id', v_id); end if;
  insert into jornadas (tipo, registro, data, quando, estado, status_final, criado_por, dados)
  values (v_tipo, m.registro, v_data, v_quando, case when v_tipo = 'saida' then 'marcada' else 'aberta' end, v_final, v_eu, jsonb_build_object('grupos', to_jsonb(coalesce(m.grupos, '{}')))) returning * into j;
  perform public.jornada_montar(j);
  perform public.registrar_ato('jornada', 'abriu', format('%s de %s%s', public.jornada_nome(v_tipo), m.nome, case when v_tipo = 'saida' and public.saida_momento(j) > now() then ', marcada para ' || public.data_por_extenso(v_data) else '' end), m.registro, null, null,
    jsonb_build_object('jornada_id', j.id, 'data', v_data, 'quando', v_quando));
  if v_tipo = 'entrada' then perform public.perfil_abrir(m.registro); end if;
  if v_tipo = 'saida' and public.saida_momento(j) <= now() then j := public.saida_executar(j.id); else j := public.jornada_conferir(j.id); end if;
  perform public.jornada_avisar(j);
  return jsonb_build_object('status', 'ok', 'id', j.id, 'estado', j.estado);
end $$;

create or replace function public.jornadas_lista()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return jsonb_build_object('status', 'ok', 'jornadas', coalesce((select jsonb_agg(public.jornada_linha(j) order by j.estado in ('concluida', 'cancelada'), j.data, j.criado_em) from (
    select * from jornadas x where (x.estado in ('marcada', 'aberta') or x.encerrada_em > now() - interval '90 days') and public.jornada_pode(x) order by x.estado in ('concluida', 'cancelada'), x.criado_em desc limit 200) j), '[]'::jsonb));
end $$;
create or replace function public.jornada_ver(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_eu integer := public.portal_registro_atual(); v_cuida boolean; v_hum boolean := public.ato_humano(); j jornadas;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  select * into j from jornadas where id = p_id;
  if not found or not public.jornada_pode(j) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'jornada', public.jornada_linha(j) || jsonb_build_object('passos', (select coalesce(jsonb_agg(jsonb_build_object('chave', x.chave, 'nome', x.nome, 'detalhe', x.detalhe, 'fase', x.fase, 'pessoas', public.pessoas_json(q.l),
      'vence_em', x.vence_em, 'atrasado', x.feito_em is null and x.vence_em < now() and j.estado in ('aberta', 'marcada'), 'feito', x.feito_em is not null, 'feito_em', x.feito_em, 'feito_por', public.pessoa_json(x.feito_por), 'automatico', x.automatico, 'nota', x.nota,
      'href', case when x.chave = 'revisao' then coalesce((select '#/acessos/revisoes/' || v.id from revisoes_acesso v where v.registro = j.registro and v.automatica order by v.aberta_em desc limit 1), x.href) else x.href end,
      'dados', x.dados, 'posso', v_hum and j.estado in ('aberta', 'marcada') and (v_cuida or coalesce(v_eu = any(q.l), false))) order by x.ordem), '[]'::jsonb)
    from jornada_passos x, lateral (select public.jornada_quem(j.registro, x.quem) as l) q where x.jornada_id = j.id)));
end $$;

-- Marcar um passo. O que o banco sabe que não aconteceu, ninguém marca.
create or replace function public.jornada_passo(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_eu integer := public.portal_registro_atual(); j jornadas; x jornada_passos; f record; v_feito boolean := coalesce((p ->> 'feito')::boolean, true); v_cuida boolean; v_l jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_cuida := public.eh_cuidador();
  select * into j from jornadas where id::text = p ->> 'id' for update;
  if not found or not public.jornada_pode(j) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select * into x from jornada_passos where jornada_id = j.id and chave = p ->> 'passo';
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if j.estado not in ('aberta', 'marcada') then return jsonb_build_object('status', 'encerrado'); end if;
  if not v_cuida and not coalesce(v_eu = any(public.jornada_quem(j.registro, x.quem)), false) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if v_feito then
    select * into f from public.jornada_fato(j, x.chave);
    if f.feito is false and (x.chave in ('sistemas', 'agentes', 'liderados', 'revogar') or (x.chave = 'conta' and j.tipo = 'saida') or not v_cuida) then
      return jsonb_build_object('status', 'invalido', 'campo', 'feito', 'motivo', case x.chave when 'sistemas' then f.detalhe || ': ainda no nome da pessoa.' when 'agentes' then f.detalhe || ': ainda no nome da pessoa.'
        when 'liderados' then 'Ainda há gente liderada por esta pessoa.' when 'revogar' then coalesce(f.detalhe, 'Ainda há acessos por tirar') || '.' when 'conta' then 'A saída ainda não aconteceu.' else 'O SOMA ainda não vê isso feito.' end); end if;
  end if;
  update jornada_passos set feito_em = case when v_feito then coalesce(feito_em, now()) end, feito_por = case when v_feito then coalesce(feito_por, v_eu) end, nota = coalesce(nullif(btrim(left(p ->> 'nota', 1000)), ''), nota) where jornada_id = j.id and chave = x.chave;
  perform public.registrar_ato('jornada', case when v_feito then 'fez' else 'reabriu' end, format('%s de %s: %s', public.jornada_nome(j.tipo), public.membro_nome(j.registro), x.nome), j.registro, null, null, jsonb_strip_nulls(jsonb_build_object('jornada_id', j.id, 'passo', x.chave, 'nota', p ->> 'nota')));
  if v_feito then j := public.jornada_conferir(j.id); end if;
  v_l := public.jornada_linha(j);
  return jsonb_build_object('status', 'ok', 'estado', j.estado, 'feitos', v_l -> 'feitos', 'total', v_l -> 'total');
end $$;
create or replace function public.jornada_cancelar(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); j jornadas;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into j from jornadas where id = p_id for update;
  if not found or not public.jornada_pode(j) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if not public.eh_cuidador() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if j.estado not in ('aberta', 'marcada') or j.executada_em is not null then return jsonb_build_object('status', 'encerrado', 'motivo', case when j.executada_em is not null then 'A saída já aconteceu: conclua os passos.' end); end if;
  update jornadas set estado = 'cancelada', encerrada_em = now() where id = j.id;
  perform public.registrar_ato('jornada', 'cancelou', format('%s de %s cancelada', public.jornada_nome(j.tipo), public.membro_nome(j.registro)), j.registro, null, null, jsonb_build_object('jornada_id', j.id));
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.jornadas_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r record; n integer := 0; j jornadas; c integer := 0;
begin
  for r in select x.id from jornadas x where x.tipo = 'saida' and x.estado = 'marcada' and public.saida_momento(x) <= now() for update skip locked loop
    j := public.saida_executar(r.id); perform public.jornada_avisar(j); n := n + 1;
    perform public.registrar_ato('jornada', 'executou', format('Saída de %s, no dia marcado', public.membro_nome(j.registro)), j.registro, null, null, jsonb_build_object('jornada_id', j.id));
  end loop;
  for r in select id from jornadas where estado in ('aberta', 'marcada') loop j := public.jornada_conferir(r.id); if j.estado = 'concluida' then c := c + 1; end if; end loop;
  return jsonb_build_object('status', 'ok', 'saidas', n, 'concluidas', c);
end $$;

-- ============================================================
-- 4. PERMISSÕES
-- ============================================================
do $$
declare f text;
begin
  foreach f in array array['contas_externas', 'jornadas', 'jornada_passos'] loop
    execute format('alter table public.%I enable row level security', f);
    execute format('revoke all on public.%I from anon, authenticated', f);
  end loop;
  foreach f in array array['jornada_quem(integer,text)', 'jornada_pode(public.jornadas)', 'jornada_linha(public.jornadas)', 'lista_nomes(text[],integer)', 'jornada_fato(public.jornadas,text)', 'jornada_conferir(uuid)', 'jornada_nome(text)',
    'jornada_montar(public.jornadas)', 'jornada_avisar(public.jornadas)', 'saida_momento(public.jornadas)', 'saida_executar(uuid)', 'saida_acompanhar(integer,text)', 'jornadas_rotina()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['conta_externa_salvar(jsonb)', 'substituto_salvar(jsonb)', 'diretorio(jsonb)', 'pessoa_ver(integer)', 'jornada_abrir(jsonb)', 'jornadas_lista()', 'jornada_ver(uuid)', 'jornada_passo(jsonb)', 'jornada_cancelar(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

reset check_function_bodies;
select public.conta_ativa_travar();
insert into public.migracoes (id, descricao) values
  ('3.0.0_5_pessoas', 'SOMA 3.0.0: o diretório, a página da pessoa, as contas lá fora, o substituto, e a entrada, a mudança e a saída em passos com dono')
on conflict (id) do nothing;

-- CONFERIR: quantas pessoas da equipe já têm a conta do Google ligada
select count(*) as "na equipe", count(c.registro) as "com conta do Google" from public.membros m left join public.contas_externas c on c.registro = m.registro and c.provedor = 'google' where public.membro_na_equipe(m.status);
