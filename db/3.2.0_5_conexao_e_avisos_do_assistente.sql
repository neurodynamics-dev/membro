-- ============================================================
-- SOMA 3.2.0, PARTE 5: A CONEXÃO E OS AVISOS DO ASSISTENTE
--
--   . Prazo: uma conexão vale 60 dias. Depois, o banco recusa tudo o que vier
--     dela, a sessão é apagada e a pessoa conecta de novo. Aviso 7 dias antes.
--   . Corte: quem sai da equipe ou tem a conta bloqueada perde na hora a sessão
--     do assistente (já era assim), a autorização e os avisos dele.
--   . Só leitura: a pessoa liga no portal, por assistente. A transação inteira
--     vira read only, então nenhuma função grava.
--   . Avisos: as notificações importantes chegam ao assistente. No que aceita
--     receber (ChatGPT, MCP Events), por webhook assinado; nos outros, junto da
--     próxima resposta. O resumo é da pessoa, que liga se quiser.
-- Pré-requisitos: 3.1.0_6 e 3.2.0_4. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.conector_cortado()') is null or to_regprocedure('public.sessoes_de(uuid)') is null or to_regprocedure('public.api_pre_request()') is null or to_regprocedure('public.notificacao_categoria(text)') is null then
    raise exception using message = 'Falta aplicar as db/3.0.0_6, 3.1.0_6 e 2.19.1_labbio_base antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- 1. tabelas: só as funções daqui leem e gravam ------------------------------------
create table if not exists public.conector_preferencias (
  conta         uuid not null,
  conector_id   text not null,
  so_leitura    boolean not null default false,
  avisos        boolean not null default true,
  resumo        text not null default 'nao' check (resumo in ('nao', 'diario', 'semanal')),
  ultimo_aviso  bigint not null default 0,      -- a última notificação entregue numa resposta
  ultimo_resumo date,
  mudou_em      timestamptz not null default now(),
  primary key (conta, conector_id));
create table if not exists public.conector_assinaturas (
  id               text primary key,            -- vem da conta, do conector, do endereço, do evento e do filtro
  conta            uuid not null,
  conector_id      text not null,
  evento           text not null check (evento in ('aviso.novo', 'resumo.pronto')),
  argumentos       jsonb not null default '{}',
  url              text not null check (url ~ '^https://' and length(url) <= 2000),
  segredo          text not null,
  segredo_antigo   text,
  segredo_antigo_ate timestamptz,
  verificada_em    timestamptz not null,
  vale_ate         timestamptz not null,
  desde_aviso      bigint not null default 0,
  ultimo_resumo    date,
  criada_em        timestamptz not null default now());
create index if not exists conector_assinaturas_conta on public.conector_assinaturas (conta, conector_id);
create table if not exists public.conector_entregas (
  id            uuid primary key default gen_random_uuid(),
  assinatura_id text not null references public.conector_assinaturas(id) on delete cascade,
  dados         jsonb not null,
  ocorreu_em    timestamptz not null default now(),
  tentativas    smallint not null default 0,
  proxima_em    timestamptz not null default now(),
  entregue_em   timestamptz,
  erro          text);
create index if not exists conector_entregas_fila on public.conector_entregas (proxima_em) where entregue_em is null;
-- a conexão que já recebeu o aviso de que vai vencer
create table if not exists public.conector_prazos_avisados (sessao uuid primary key, em timestamptz not null default now());
do $$ declare t text; begin
  foreach t in array array['conector_preferencias', 'conector_assinaturas', 'conector_entregas', 'conector_prazos_avisados'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- 2. a conexão vale? ---------------------------------------------------------------
create or replace function public.conector_prazo()
returns interval language sql immutable as $$ select interval '60 days' $$;

-- por que esta conta não pode usar este conector; nulo se pode
create or replace function public.conector_barrado(p_conta uuid, p_conector text)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from contas_bloqueadas where conta = p_conta) then 'desativado'
    when not exists (select 1 from perfis p left join membros m on m.registro = p.registro where p.id = p_conta
                       and case when m.registro is null then p.papel = 'admin' else public.membro_na_equipe(m.status) end) then 'desativado'
    when exists (select 1 from agentes_ia a where a.conector_id = p_conector
       and (a.corte_geral or (a.dono = (select registro from perfis where id = p_conta) and (a.situacao <> 'ativo' or a.vence_em < now())
              and not exists (select 1 from agentes_ia b where b.conector_id = a.conector_id and b.dono = a.dono and b.situacao = 'ativo' and b.vence_em >= now())))) then 'cortado' end
$$;

-- quando esta conexão começou; nulo se ela não existe mais
create or replace function public.conector_desde()
returns timestamptz language sql stable security definer set search_path = public as $$
  select case when nullif(current_setting('request.jwt.claims', true), '')::jsonb ? 'session_id'
    then (select s.criada_em from public.sessoes_de(auth.uid()) s where s.id::text = nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id')
    else (select max(s.criada_em) from public.sessoes_de(auth.uid()) s where s.conector_id = public.conector_atual()) end
$$;
create or replace function public.conector_vencido()
returns boolean language sql stable security definer set search_path = public as $$
  select case when public.conector_atual() is null then false else coalesce(public.conector_desde() < now() - public.conector_prazo(), true) end
$$;

-- a mesma da 3.0.0, e agora também quem saiu da equipe e a conexão vencida.
-- conta_ativa() passa por aqui, e com ela todo o banco.
create or replace function public.conector_cortado()
returns boolean language sql stable security definer set search_path = public as $$
  select case when public.conector_atual() is null then false
    else public.conector_barrado(auth.uid(), public.conector_atual()) is not null or public.conector_vencido() end
$$;

create or replace function public.conector_so_leitura()
returns boolean language sql stable security definer set search_path = public as $$
  select case when public.conector_atual() is null then false
    else coalesce((select so_leitura from conector_preferencias where conta = auth.uid() and conector_id = public.conector_atual()), false) end
$$;

-- 3. a porta da API: a mesma da 2.19.1, com o conector antes ---------------------------
-- As funções conector_estado e conector_avisos_* cuidam só da própria conexão e
-- conferem o acesso por dentro: passam mesmo em só leitura.
create or replace function public.api_pre_request()
returns void language plpgsql stable security definer set search_path = public as $$
declare v_path text := coalesce(current_setting('request.path', true), '');
begin
  if public.conector_atual() is not null and v_path !~ '^/rpc/conector_(estado|avisos_[a-z_]+)$' then
    if public.conector_vencido() then
      raise exception using errcode = '42501', message = 'A conexão deste assistente venceu.', hint = 'Conecte o assistente de novo.'; end if;
    if public.conector_so_leitura() then perform set_config('transaction_read_only', 'on', true); end if;
  end if;
  if not public.conta_externa() then return; end if;
  if v_path ~ '^/rpc/labbio_[a-z0-9_]+$' then return; end if;
  raise exception using errcode = '42501',
    message = 'Esta conta é do painel do LABBIO e não acessa o portal da equipe.',
    hint = 'Use membro.neurodynamics.dev/labbio/';
end $$;
revoke all on function public.api_pre_request() from public;
grant execute on function public.api_pre_request() to anon, authenticated;

-- o Storage não passa pela porta da API
create or replace function public.conector_grava_arquivo()
returns boolean language sql stable security definer set search_path = public as $$
  select case when public.conector_atual() is null then true else not public.conector_cortado() and not public.conector_so_leitura() end
$$;
do $$ begin
  if to_regclass('storage.objects') is null then return; end if;
  execute 'drop policy if exists conector_insere on storage.objects';
  execute 'drop policy if exists conector_muda on storage.objects';
  execute 'drop policy if exists conector_apaga on storage.objects';
  execute 'create policy conector_insere on storage.objects as restrictive for insert to authenticated with check ((select public.conector_grava_arquivo()))';
  execute 'create policy conector_muda on storage.objects as restrictive for update to authenticated using ((select public.conector_grava_arquivo()))';
  execute 'create policy conector_apaga on storage.objects as restrictive for delete to authenticated using ((select public.conector_grava_arquivo()))';
end $$;

-- 4. encerrar ------------------------------------------------------------------------
-- Apaga a sessão, a autorização (a próxima conexão pergunta de novo) e os avisos.
create or replace function public.conector_encerrar(p_conta uuid, p_conector text default null, p_antes timestamptz default 'infinity')
returns integer language plpgsql volatile security definer set search_path = public as $$
declare n integer := 0;
begin
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1 and oauth_client_id is not null and ($2 is null or oauth_client_id::text = $2) and created_at < $3' using p_conta, p_conector, p_antes;
    get diagnostics n = row_count;
    if to_regclass('auth.oauth_consents') is not null then
      execute 'update auth.oauth_consents c set revoked_at = greatest(now(), c.granted_at) where c.user_id = $1 and c.revoked_at is null and ($2 is null or c.client_id::text = $2) and c.granted_at < $3
                and not exists (select 1 from auth.sessions s where s.user_id = c.user_id and s.oauth_client_id = c.client_id)' using p_conta, p_conector, p_antes;
    end if;
  end if;
  delete from conector_assinaturas a where a.conta = p_conta and (p_conector is null or a.conector_id = p_conector)
     and not exists (select 1 from public.sessoes_de(p_conta) s where s.conector_id = a.conector_id);
  return n;
exception when insufficient_privilege or undefined_table or undefined_column then
  raise warning 'conector_encerrar: o banco não pode mexer no esquema auth (%)', sqlerrm;
  delete from conector_assinaturas where conta = p_conta and (p_conector is null or conector_id = p_conector);
  return null;
end $$;

-- a mesma da 3.0.0: a saída da equipe e o bloqueio da conta passam por aqui
create or replace function public.sessoes_apagar(p_conta uuid)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare n integer := 0; m integer;
begin
  m := public.conector_encerrar(p_conta);
  if to_regclass('auth.sessions') is null then return 0; end if;
  execute 'delete from auth.sessions where user_id = $1' using p_conta;
  get diagnostics n = row_count;
  return n + coalesce(m, 0);
exception when insufficient_privilege then   -- a conta já não chama nada; a saída e o bloqueio não podem parar por isto
  raise warning 'sessoes_apagar: o banco não pode apagar em auth.sessions';
  return null;
end $$;

-- a cada 15 minutos, a rede de segurança: o que venceu, o que ficou de quem saiu, e o aviso de 7 dias
create or replace function public.conector_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare s record; n_v integer := 0; n_c integer := 0; n_a integer := 0;
begin
  for s in select conta, conector_id, min(criada_em) as desde from public.sessoes_de() where conector_id is not null group by 1, 2 loop
    if public.conector_barrado(s.conta, s.conector_id) = 'desativado' then n_c := n_c + coalesce(public.conector_encerrar(s.conta, s.conector_id), 0);
    elsif s.desde < now() - public.conector_prazo() then n_v := n_v + coalesce(public.conector_encerrar(s.conta, s.conector_id, now() - public.conector_prazo()), 0); end if;
  end loop;
  for s in select x.id, x.conector_id, x.criada_em, p.registro from public.sessoes_de() x join perfis p on p.id = x.conta
            where x.conector_id is not null and p.registro is not null and x.criada_em < now() - public.conector_prazo() + interval '7 days'
              and not exists (select 1 from public.sessoes_de(x.conta) y where y.conector_id = x.conector_id and y.criada_em > x.criada_em) loop
    insert into conector_prazos_avisados (sessao) values (s.id) on conflict do nothing;
    if found then
      n_a := n_a + 1;
      perform public.notificar(array[s.registro], 'sistema_conector', 'Conexão a renovar: ' || coalesce(public.conector_nome(s.conector_id), 'assistente'),
        'Vale até ' || to_char((s.criada_em + public.conector_prazo()) at time zone 'America/Sao_Paulo', 'DD/MM') || '. Depois, conecte o assistente de novo.', '#/conta/seguranca');
    end if;
  end loop;
  delete from conector_prazos_avisados where em < now() - interval '30 days';
  delete from conector_assinaturas where vale_ate < now() - interval '1 day';
  delete from conector_entregas where ocorreu_em < now() - interval '7 days';
  return jsonb_build_object('status', 'ok', 'vencidas', n_v, 'cortadas', n_c, 'avisadas', n_a);
end $$;

-- a mesma da 3.1.0, com a conector_rotina no fim
create or replace function public.rotina_acessos()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r jsonb := '{"status":"ok"}'::jsonb; f text; j jsonb;
begin
  if not pg_try_advisory_xact_lock(hashtext('rotina_acessos')) then return jsonb_build_object('status', 'ocupada'); end if;
  -- uma parte que falhe não leva as outras. As regras dos grupos vêm antes das reuniões: quem entra já recebe o convite
  foreach f in array array['jornadas_rotina', 'acessos_vencer', 'pedidos_escalar', 'grupo_regra_aplicar', 'reunioes_rotina', 'pcm_agendar', 'acomp_rodadas_rotina', 'reporte_rotina', 'recadastro_rotina', 'inventario_rotina', 'disciplina_rotina', 'progresso_rotina', 'conector_rotina'] loop
    begin execute format('select to_jsonb(public.%I())', f) into j;
    exception when others then j := jsonb_build_object('status', 'erro', 'erro', sqlerrm); raise warning 'rotina_acessos: % falhou: %', f, sqlerrm; end;
    r := r || jsonb_build_object(f, j);
  end loop;
  return r;
end $$;

-- o que o conector pergunta a cada chamada. Vencida, a sessão sai já: o assistente pede para conectar de novo.
create or replace function public.conector_estado()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_c text := public.conector_atual(); v_b text; p conector_preferencias; v_d timestamptz;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'sem_sessao'); end if;
  if v_c is null then return jsonb_build_object('status', case when public.conta_ativa() then 'ok' else 'desativado' end, 'so_leitura', false); end if;
  v_b := public.conector_barrado(auth.uid(), v_c);
  if v_b is null and (public.conta_quiosque() or public.conta_externa()) then v_b := 'desativado'; end if;
  if v_b is not null then
    if v_b = 'desativado' then perform public.conector_encerrar(auth.uid(), v_c); end if;
    return jsonb_build_object('status', v_b); end if;
  if public.conector_vencido() then
    perform public.conector_encerrar(auth.uid(), v_c, now() - public.conector_prazo());
    return jsonb_build_object('status', 'reconectar'); end if;
  v_d := public.conector_desde();
  select * into p from conector_preferencias where conta = auth.uid() and conector_id = v_c;
  return jsonb_build_object('status', 'ok', 'so_leitura', coalesce(p.so_leitura, false), 'avisos', coalesce(p.avisos, true), 'resumo', coalesce(p.resumo, 'nao'), 'vale_ate', v_d + public.conector_prazo());
end $$;

-- 5. as escolhas da pessoa -------------------------------------------------------------
-- A escolha fica quando a conexão cai (vale_ate nulo): quem reconecta volta ao modo que tinha.
create or replace function public.conector_preferencias_minhas()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return jsonb_build_object('status', 'ok', 'conectores', coalesce((select jsonb_agg(jsonb_build_object('conector_id', c.id, 'so_leitura', coalesce(p.so_leitura, false), 'avisos', coalesce(p.avisos, true),
      'resumo', coalesce(p.resumo, 'nao'), 'vale_ate', c.desde + public.conector_prazo(),
      'recebe', exists (select 1 from conector_assinaturas a where a.conta = auth.uid() and a.conector_id = c.id and a.vale_ate > now())))
    from (select x.id, max(x.desde) as desde from (select conector_id as id, criada_em as desde from public.sessoes_de(auth.uid()) where conector_id is not null
            union all select conector_id, null from conector_preferencias where conta = auth.uid()) x group by 1) c
    left join conector_preferencias p on p.conta = auth.uid() and p.conector_id = c.id), '[]'::jsonb));
end $$;

create or replace function public.conector_guardar(p_conector text, p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r conector_preferencias;
begin
  if p ? 'resumo' and coalesce(p ->> 'resumo', '') not in ('nao', 'diario', 'semanal') then return jsonb_build_object('status', 'invalido', 'campo', 'resumo'); end if;
  insert into conector_preferencias (conta, conector_id) values (auth.uid(), p_conector) on conflict do nothing;
  update conector_preferencias set so_leitura = coalesce((p ->> 'so_leitura')::boolean, so_leitura), avisos = coalesce((p ->> 'avisos')::boolean, avisos), resumo = coalesce(p ->> 'resumo', resumo),
         mudou_em = now() where conta = auth.uid() and conector_id = p_conector returning * into r;
  return jsonb_build_object('status', 'ok', 'so_leitura', r.so_leitura, 'avisos', r.avisos, 'resumo', r.resumo);
end $$;
-- no portal: tudo. Só ali o modo só leitura muda.
create or replace function public.conector_preferencias_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(true); v_c text := btrim(coalesce(p ->> 'conector_id', ''));
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if length(v_c) not between 1 and 200 then return jsonb_build_object('status', 'invalido', 'campo', 'conector_id'); end if;
  return public.conector_guardar(v_c, p - 'conector_id');
end $$;
-- pelo assistente: os avisos e o resumo dele mesmo
create or replace function public.conector_avisos_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if public.conector_atual() is null then return jsonb_build_object('status', 'so_pelo_conector'); end if;
  return public.conector_guardar(public.conector_atual(), p - 'so_leitura');
end $$;

-- 6. o que vira aviso --------------------------------------------------------------------
-- Tudo, menos o que é volume: etapa e comentário de atividade, resposta a convite e testes.
create or replace function public.conector_aviso_importante(p_tipo text)
returns boolean language sql immutable as $$
  select coalesce(p_tipo, '') not in ('', 'atividade_moveu', 'atividade_comentario', 'agenda_resposta', 'quadro_liberado', 'feedback_novo', 'teste_email', 'teste_push') $$;
create or replace function public.conector_aviso_reservado(p_tipo text)
returns boolean language sql immutable as $$
  select p_tipo like 'acomp\_%' or p_tipo like 'disciplina%' or p_tipo in ('pessoal_ocorrencia', 'pessoal_acompanhamento', 'reporte_sinalizacao') $$;
create or replace function public.conector_aviso_assunto(p_tipo text)
returns text language sql immutable as $$
  select case when public.conector_aviso_reservado(p_tipo) then 'pessoal' else coalesce(public.notificacao_categoria(p_tipo), 'sistema') end $$;
-- acompanhamento e ocorrência não saem do SOMA: vai só o endereço
create or replace function public.conector_aviso_json(n public.notificacoes)
returns jsonb language sql stable as $$
  select jsonb_build_object('aviso_id', n.id::text, 'assunto', public.conector_aviso_assunto(n.tipo),
    'titulo', case when public.conector_aviso_reservado(n.tipo) then 'Novidade no acompanhamento' else left(n.titulo, 300) end,
    'texto', case when public.conector_aviso_reservado(n.tipo) then 'Abra no SOMA para ler.' else left(coalesce(n.corpo, ''), 1000) end,
    'link', case when n.href like '#%' then 'https://membro.neurodynamics.dev/' || n.href when n.href like 'https://%' then n.href else 'https://membro.neurodynamics.dev/#/caixa' end,
    'criado_em', n.criado_em) $$;

create or replace function public.conector_resumo_de(p_reg integer, p_dias integer)
returns jsonb language sql stable security definer set search_path = public as $$
  with h as (select (now() at time zone 'America/Sao_Paulo')::date as hoje, greatest(1, least(coalesce(p_dias, 1), 7)) as dias)
  select jsonb_build_object('de', h.hoje, 'ate', h.hoje + h.dias - 1,
    'eventos', coalesce((select jsonb_agg(x order by x ->> 'data', x ->> 'inicio' nulls first) from (select jsonb_build_object('titulo', e.titulo, 'data', e.data, 'inicio', to_char(e.hora_inicio, 'HH24:MI'), 'fim', to_char(e.hora_fim, 'HH24:MI'),
        'falta_responder', exists (select 1 from evento_participantes q where q.evento_id = e.id and q.registro = p_reg and q.registro <> e.owner_registro and coalesce(q.resposta, 'pendente') = 'pendente')) as x
        from eventos e where e.data between h.hoje and h.hoje + h.dias - 1 and lower(coalesce(e.status, '')) not like 'cancelad%'
         and (e.owner_registro = p_reg or exists (select 1 from evento_participantes q where q.evento_id = e.id and q.registro = p_reg and coalesce(q.resposta, '') <> 'nao')) order by e.data, e.hora_inicio limit 20) y), '[]'::jsonb),
    'atividades', coalesce((select jsonb_agg(x) from (select jsonb_build_object('codigo', a.codigo, 'titulo', a.titulo, 'prazo', a.prazo, 'atrasada', a.prazo < h.hoje) as x
        from atividades a where a.responsavel = p_reg and not coalesce(a.arquivada, false) and a.status <> 'concluida' and a.prazo <= h.hoje + 7 order by a.prazo limit 15) y), '[]'::jsonb),
    'avisos_nao_lidos', (select count(*) from notificacoes n where n.registro = p_reg and not coalesce(n.lida, false)),
    'avisos', coalesce((select jsonb_agg(x) from (select public.conector_aviso_json(n) as x from notificacoes n where n.registro = p_reg and not coalesce(n.lida, false) and public.conector_aviso_importante(n.tipo)
        and n.criado_em > now() - make_interval(days => h.dias) order by n.id desc limit 8) y), '[]'::jsonb),
    'link', 'https://membro.neurodynamics.dev/#/') from h
$$;

-- a vez do resumo: diário nos dias úteis, semanal na segunda, a partir das 8h
create or replace function public.conector_resumo_na_hora(p_resumo text, p_ultimo date)
returns boolean language sql stable as $$
  select extract(hour from l.t) >= 8 and case p_resumo
      when 'diario' then extract(isodow from l.t) < 6 and coalesce(p_ultimo < l.t::date, true)
      when 'semanal' then coalesce(p_ultimo < date_trunc('week', l.t)::date, true) else false end
    from (select now() at time zone 'America/Sao_Paulo' as t) l $$;

-- junto da resposta de uma ferramenta: o que ainda não foi dito a este assistente
create or replace function public.conector_avisos_colher()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_c text := public.conector_atual(); v_reg integer := public.portal_registro_atual(); p conector_preferencias; v_av jsonb := '[]'; v_n integer := 0; v_max bigint; v_r jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_c is null or v_reg is null then return jsonb_build_object('status', 'ok', 'total', 0, 'avisos', '[]'::jsonb); end if;
  insert into conector_preferencias (conta, conector_id) values (auth.uid(), v_c) on conflict do nothing;
  select * into p from conector_preferencias where conta = auth.uid() and conector_id = v_c for update skip locked;
  if not found then return jsonb_build_object('status', 'ok', 'total', 0, 'avisos', '[]'::jsonb); end if;   -- outra resposta está levando agora
  if p.avisos and not exists (select 1 from conector_assinaturas a where a.conta = p.conta and a.conector_id = v_c and a.evento = 'aviso.novo' and a.vale_ate > now()) then
    select count(*), max(id) into v_n, v_max from notificacoes n where n.registro = v_reg and n.id > p.ultimo_aviso and not coalesce(n.lida, false) and n.criado_em > now() - interval '7 days' and public.conector_aviso_importante(n.tipo);
    if v_n > 0 then
      select jsonb_agg(x) into v_av from (select public.conector_aviso_json(n) as x from notificacoes n where n.registro = v_reg and n.id > p.ultimo_aviso and n.id <= v_max and not coalesce(n.lida, false)
          and n.criado_em > now() - interval '7 days' and public.conector_aviso_importante(n.tipo) order by n.id desc limit 5) y;
      update conector_preferencias set ultimo_aviso = v_max where conta = p.conta and conector_id = v_c;
    end if;
  end if;
  if public.conector_resumo_na_hora(p.resumo, p.ultimo_resumo) and not exists (select 1 from conector_assinaturas a where a.conta = p.conta and a.conector_id = v_c and a.evento = 'resumo.pronto' and a.vale_ate > now()) then
    v_r := public.conector_resumo_de(v_reg, case p.resumo when 'semanal' then 7 else 1 end);
    update conector_preferencias set ultimo_resumo = (now() at time zone 'America/Sao_Paulo')::date where conta = p.conta and conector_id = v_c;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('status', 'ok', 'total', v_n, 'avisos', v_av, 'resumo', v_r));
end $$;

create or replace function public.conector_avisos_resumo(p_dias integer default 1)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acesso_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if public.portal_registro_atual() is null then return jsonb_build_object('status', 'sem_registro'); end if;
  return jsonb_build_object('status', 'ok', 'resumo', public.conector_resumo_de(public.portal_registro_atual(), p_dias));
end $$;

-- 7. as assinaturas (MCP Events, webhook) ---------------------------------------------------
create or replace function public.conector_assinatura_id(p_evento text, p_args jsonb, p_url text)
returns text language sql stable set search_path = public as $$
  select 'sub_' || md5(concat_ws('|', auth.uid()::text, public.conector_atual(), p_url, p_evento, coalesce(p_args, '{}'::jsonb)::text)) $$;

-- p: {evento, argumentos, url, segredo, ttl_ms?, verificada?}. Responde "verificar" até o endereço ter provado que é de quem pede.
create or replace function public.conector_avisos_assinar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acesso_barrado(); v_c text := public.conector_atual(); v_reg integer := public.portal_registro_atual(); v_ev text := p ->> 'evento'; v_args jsonb := coalesce(p -> 'argumentos', '{}'::jsonb); v_url text := p ->> 'url';
  v_seg text := p ->> 'segredo'; v_id text; v_ate timestamptz; v_ver timestamptz; a conector_assinaturas; v_ass text[];
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_c is null then return jsonb_build_object('status', 'so_pelo_conector'); end if;
  if v_reg is null then return jsonb_build_object('status', 'sem_registro'); end if;
  if v_ev is null or v_ev not in ('aviso.novo', 'resumo.pronto') then return jsonb_build_object('status', 'invalido', 'campo', 'evento'); end if;
  if v_url is null or v_url !~ '^https://' or length(v_url) > 2000 then return jsonb_build_object('status', 'invalido', 'campo', 'url'); end if;
  if v_seg is null or v_seg !~ '^whsec_[A-Za-z0-9+/_=-]{32,100}$' then return jsonb_build_object('status', 'invalido', 'campo', 'segredo'); end if;
  if v_ev = 'aviso.novo' and v_args ? 'assuntos' then
    if jsonb_typeof(v_args -> 'assuntos') <> 'array' then return jsonb_build_object('status', 'invalido', 'campo', 'assuntos'); end if;
    v_ass := array(select distinct x from jsonb_array_elements_text(v_args -> 'assuntos') x order by x);
    if exists (select 1 from unnest(v_ass) x where x not in (select c ->> 'chave' from jsonb_array_elements(public.notificacao_categorias()) c)) then return jsonb_build_object('status', 'invalido', 'campo', 'assuntos'); end if;
    v_args := case when v_ass = '{}' then '{}'::jsonb else jsonb_build_object('assuntos', to_jsonb(v_ass)) end;
  else v_args := '{}'; end if;

  v_id := public.conector_assinatura_id(v_ev, v_args, v_url);
  select * into a from conector_assinaturas where id = v_id for update;
  if a.id is null and (select count(*) from conector_assinaturas where conta = auth.uid() and conector_id = v_c and vale_ate > now()) >= 10 then return jsonb_build_object('status', 'muitos'); end if;
  v_ver := case when coalesce((p ->> 'verificada')::boolean, false) then now()
    else (select max(verificada_em) from conector_assinaturas where conta = auth.uid() and conector_id = v_c and url = v_url and verificada_em > now() - interval '1 day') end;
  if v_ver is null then return jsonb_build_object('status', 'verificar', 'id', v_id); end if;
  -- uma semana no máximo, e nunca além da própria conexão
  v_ate := least(now() + least(greatest(coalesce((p ->> 'ttl_ms')::numeric, 604800000), 600000), 604800000) * interval '1 millisecond', public.conector_desde() + public.conector_prazo());
  insert into conector_assinaturas as t (id, conta, conector_id, evento, argumentos, url, segredo, verificada_em, vale_ate, desde_aviso, ultimo_resumo)
  values (v_id, auth.uid(), v_c, v_ev, v_args, v_url, v_seg, v_ver, v_ate, coalesce((select max(id) from notificacoes), 0),
          case when extract(hour from now() at time zone 'America/Sao_Paulo') >= 8 then (now() at time zone 'America/Sao_Paulo')::date end)
  on conflict (id) do update set segredo = excluded.segredo, verificada_em = excluded.verificada_em, vale_ate = excluded.vale_ate,
    segredo_antigo = case when t.segredo <> excluded.segredo then t.segredo else t.segredo_antigo end,
    segredo_antigo_ate = case when t.segredo <> excluded.segredo then now() + interval '10 minutes' else t.segredo_antigo_ate end;
  -- pedir para acompanhar é ligar; renovar não religa o que a pessoa desligou no portal
  if a.id is null then
    perform public.conector_guardar(v_c, case v_ev when 'aviso.novo' then '{"avisos":true}'::jsonb
      else jsonb_build_object('resumo', coalesce((select nullif(resumo, 'nao') from conector_preferencias where conta = auth.uid() and conector_id = v_c), 'diario')) end);
  end if;
  return jsonb_build_object('status', 'ok', 'id', v_id, 'vale_ate', v_ate);
end $$;

create or replace function public.conector_avisos_cancelar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_args jsonb := coalesce(p -> 'argumentos', '{}'::jsonb);
begin
  if auth.uid() is null or public.conector_atual() is null then return jsonb_build_object('status', 'so_pelo_conector'); end if;
  v_args := case when p ->> 'evento' = 'aviso.novo' and jsonb_typeof(v_args -> 'assuntos') = 'array' and v_args -> 'assuntos' <> '[]'::jsonb
    then jsonb_build_object('assuntos', to_jsonb(array(select distinct x from jsonb_array_elements_text(v_args -> 'assuntos') x order by x))) else '{}'::jsonb end;
  delete from conector_assinaturas where id = public.conector_assinatura_id(p ->> 'evento', v_args, p ->> 'url') and conta = auth.uid();
  return jsonb_build_object('status', 'ok');
end $$;

-- 8. a fila de entregas: só a função notificar-email (service_role) ----------------------------
create or replace function public.conector_entregas_lote(p_limite integer default 100)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a record; v_max bigint; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; r jsonb;
begin
  for a in select t.*, pf.registro, coalesce(p.avisos, true) as quer_avisos, coalesce(p.resumo, 'nao') as resumo, public.conector_barrado(t.conta, t.conector_id) as barrado,
                  exists (select 1 from public.sessoes_de(t.conta) s where s.conector_id = t.conector_id and s.criada_em > now() - public.conector_prazo()) as viva
             from conector_assinaturas t join perfis pf on pf.id = t.conta left join conector_preferencias p on p.conta = t.conta and p.conector_id = t.conector_id
            where t.vale_ate > now() for update of t skip locked loop
    if a.barrado is not null or not a.viva then delete from conector_assinaturas where id = a.id; continue; end if;
    if a.evento = 'aviso.novo' then
      select max(id) into v_max from notificacoes where registro = a.registro and id > a.desde_aviso;
      if v_max is null then continue; end if;
      if a.quer_avisos then
        insert into conector_entregas (assinatura_id, dados, ocorreu_em)
        select a.id, public.conector_aviso_json(n), n.criado_em from notificacoes n where n.registro = a.registro and n.id > a.desde_aviso and n.id <= v_max and n.criado_em > now() - interval '1 day'
           and not coalesce(n.lida, false) and public.conector_aviso_importante(n.tipo) and (not a.argumentos ? 'assuntos' or a.argumentos -> 'assuntos' ? public.conector_aviso_assunto(n.tipo)) order by n.id limit 50;
      end if;
      update conector_assinaturas set desde_aviso = v_max where id = a.id;
    elsif public.conector_resumo_na_hora(a.resumo, a.ultimo_resumo) then
      insert into conector_entregas (assinatura_id, dados) values (a.id, public.conector_resumo_de(a.registro, case a.resumo when 'semanal' then 7 else 1 end));
      update conector_assinaturas set ultimo_resumo = v_hoje where id = a.id;
    end if;
  end loop;
  -- a próxima tentativa já fica marcada: se a passada cair no meio, a entrega volta com o mesmo id
  with pega as (select e.id from conector_entregas e join conector_assinaturas s on s.id = e.assinatura_id where e.entregue_em is null and e.proxima_em <= now() and e.tentativas < 6 and s.vale_ate > now()
                 order by e.ocorreu_em limit greatest(1, least(p_limite, 200)) for update of e skip locked),
       foi as (update conector_entregas e set tentativas = e.tentativas + 1, proxima_em = now() + interval '1 minute' * power(2, e.tentativas) from pega where e.id = pega.id returning e.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'assinatura_id', s.id, 'url', s.url, 'segredo', s.segredo, 'segredo_antigo', case when s.segredo_antigo_ate > now() then s.segredo_antigo end,
      'evento', s.evento, 'dados', f.dados, 'ocorreu_em', f.ocorreu_em) order by f.ocorreu_em), '[]'::jsonb) into r from foi f join conector_assinaturas s on s.id = f.assinatura_id;
  return r;
end $$;
-- p: {ok:[id], mortas:[assinatura_id], recusadas:[id], falhas:[{id, erro}]}
create or replace function public.conector_entregas_baixa(p jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  update conector_entregas set entregue_em = now(), erro = null where id::text in (select jsonb_array_elements_text(coalesce(p -> 'ok', '[]')));
  update conector_entregas set tentativas = 6, erro = 'recusada pelo tamanho' where id::text in (select jsonb_array_elements_text(coalesce(p -> 'recusadas', '[]')));
  update conector_entregas e set erro = left(f ->> 'erro', 300) from jsonb_array_elements(coalesce(p -> 'falhas', '[]')) f where e.id::text = f ->> 'id';
  delete from conector_assinaturas where id in (select jsonb_array_elements_text(coalesce(p -> 'mortas', '[]')));
end $$;

-- 9. quem chama o quê ----------------------------------------------------------------------------
do $$ declare f text; begin
  foreach f in array array['conector_barrado(uuid, text)', 'conector_desde()', 'conector_vencido()', 'conector_so_leitura()', 'conector_encerrar(uuid, text, timestamptz)', 'sessoes_apagar(uuid)', 'conector_rotina()', 'rotina_acessos()',
      'conector_guardar(text, jsonb)', 'conector_aviso_json(public.notificacoes)', 'conector_resumo_de(integer, integer)', 'conector_assinatura_id(text, jsonb, text)', 'conector_entregas_lote(integer)', 'conector_entregas_baixa(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['conector_estado()', 'conector_preferencias_minhas()', 'conector_preferencias_salvar(jsonb)', 'conector_avisos_salvar(jsonb)', 'conector_avisos_colher()', 'conector_avisos_resumo(integer)',
      'conector_avisos_assinar(jsonb)', 'conector_avisos_cancelar(jsonb)', 'conector_grava_arquivo()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.conector_entregas_lote(integer), public.conector_entregas_baixa(jsonb) to service_role';
  end if;
end $$;

insert into public.migracoes (id, descricao) values ('3.2.0_5_conexao_e_avisos_do_assistente',
  'SOMA 3.2.0: a conexão do assistente vale 60 dias e cai com a conta, o modo só leitura, e as notificações e o resumo pelo assistente')
on conflict (id) do nothing;
