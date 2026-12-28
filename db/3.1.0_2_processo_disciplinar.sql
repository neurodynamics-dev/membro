-- ============================================================
-- SOMA 3.1.0 (2 de 6): OCORRÊNCIAS E PROCESSO DISCIPLINAR
--
--   1ª instância: uma falta à reunião geral sem justificativa aceita, uma
--     sinalização no reporte ou uma advertência do Pessoal vale UM ponto,
--     por 60 dias contados do fato. A pessoa lê o motivo, sabe até quando
--     vale e contesta em cinco dias úteis.
--   2ª instância: dois pontos em 60 dias abrem o processo. A pessoa tem
--     cinco dias úteis para a defesa, com conversa se quiser.
--   3ª instância: a Coordenação decide em até dez dias úteis: arquivar,
--     plano de 30 dias ou desligar. Contra o desligamento cabe recurso, em
--     cinco dias úteis, a quem dirige a equipe.
--   Conduta grave abre o processo sem passar pelos pontos.
--
-- NADA AQUI DESLIGA NEM TIRA ACESSO DE NINGUÉM: a rotina muda prazos e
-- avisa; quem decide é sempre uma pessoa, e a saída é a jornada de sempre.
-- Pré-requisito: 3.1.0_1. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.acomp_gere()') is null then raise exception using message = 'Falta aplicar a db/3.1.0_1_acompanhamento.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

alter table public.atividades drop constraint if exists atividades_origem_tipo_check;
alter table public.atividades add constraint atividades_origem_tipo_check check (origem_tipo is null or origem_tipo in ('solicitacao', 'apontamento', 'ocorrencia', 'reporte', 'newsletter', 'disciplina'));

create table if not exists public.disciplina_processos (
  id                  uuid primary key default gen_random_uuid(),
  registro            integer not null references public.membros(registro) on delete cascade,
  motivo              text not null check (motivo in ('pontos', 'grave')),
  categoria           text check (categoria in ('assedio', 'violencia', 'sigilo', 'fraude', 'dano')),
  motivos             text,
  estado              text not null default 'defesa' check (estado in ('defesa', 'decisao', 'plano', 'recurso', 'desligamento', 'arquivado', 'encerrado')),
  aberto_em           timestamptz not null default now(),
  aberto_por          integer references public.membros(registro) on delete set null,   -- quem apurou a conduta grave
  defesa_ate          timestamptz not null,
  defesa              text,
  defesa_em           timestamptz,
  defesa_anotada_por  integer references public.membros(registro) on delete set null,   -- quem não tem acesso ao SOMA defende-se por outro meio
  conversa_pedida     boolean not null default false,
  conversa_em         timestamptz,
  conversa            text,
  conversa_por        integer references public.membros(registro) on delete set null,
  decidir_ate         timestamptz,
  decisao             text check (decisao in ('arquivar', 'plano', 'desligar')),
  decisao_motivos     text,
  decidido_por        integer references public.membros(registro) on delete set null,
  decidido_em         timestamptz,
  plano               text,
  plano_ate           timestamptz,
  recurso_ate         timestamptz,
  recurso             text,
  recurso_em          timestamptz,
  recurso_decisao     text check (recurso_decisao in ('desligar', 'plano', 'arquivar')),
  recurso_motivos     text,
  recurso_por         integer references public.membros(registro) on delete set null,
  recurso_decidido_em timestamptz,
  lembrete_em         timestamptz,
  atraso_em           timestamptz,
  cartoes             uuid[] not null default '{}',
  jornada_id          uuid,
  encerrado_em        timestamptz,
  check (motivo = 'pontos' or categoria is not null)
);
create unique index if not exists disciplina_um_processo on public.disciplina_processos (registro) where estado not in ('arquivado', 'encerrado');

create table if not exists public.disciplina_pontos (
  id             uuid primary key default gen_random_uuid(),
  registro       integer not null references public.membros(registro) on delete cascade,
  origem         text not null check (origem in ('falta_reuniao', 'sinalizacao', 'advertencia')),
  origem_id      text not null,
  fato_em        timestamptz not null,
  relato         text not null,
  resposta       text,                          -- na advertência, o que a pessoa disse ao ser ouvida
  apontado_por   integer references public.membros(registro) on delete set null,
  estado         text not null default 'valendo' check (estado in ('valendo', 'contestado', 'anulado')),
  contestar_ate  timestamptz,
  contestacao    text,
  contestado_em  timestamptz,
  decisao        text,
  decidido_por   integer references public.membros(registro) on delete set null,
  decidido_em    timestamptz,
  acordo         text,
  acordo_em      timestamptz,
  acordo_por     integer references public.membros(registro) on delete set null,
  cartao         uuid,
  processo_id    uuid references public.disciplina_processos(id) on delete set null,
  criado_em      timestamptz not null default now(),
  unique (origem, origem_id)
);
create index if not exists disciplina_pontos_de on public.disciplina_pontos (registro, fato_em desc);

create table if not exists public.disciplina_eventos (
  id          bigint generated always as identity primary key,
  processo_id uuid not null references public.disciplina_processos(id) on delete cascade,
  autor       integer references public.membros(registro) on delete set null,
  texto       text not null,
  em          timestamptz not null default now()
);
create index if not exists disciplina_eventos_de on public.disciplina_eventos (processo_id, em);

do $$ declare t text; begin
  foreach t in array array['disciplina_pontos', 'disciplina_processos', 'disciplina_eventos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ============================================================
-- 1. QUEM É QUEM
-- ============================================================
create or replace function public.disciplina_coordenacao()
returns integer[] language sql stable security definer set search_path = public as $$ select coalesce(public.grupo_ativos(public.grupo_por_nome('NRO_COORD_OFFICE')), '{}') $$;
-- quem dirige a equipe: o cargo Head; sem ele, quem não tem gestor e lidera
create or replace function public.disciplina_direcao()
returns integer[] language sql stable security definer set search_path = public as $$
  select coalesce(nullif(array(select registro from membros where public.membro_na_equipe(status) and public.texto_norm(cargo) = 'head'), '{}'),
                  array(select registro from membros where public.membro_na_equipe(status) and gestor_registro is null and public.eh_gestor(registro))) $$;
-- decide a Coordenação, menos a própria pessoa, quem apontou, quem apurou e quem julga o recurso
create or replace function public.disciplina_decisores(p public.disciplina_processos)
returns integer[] language sql stable security definer set search_path = public as $$
  select array(select x from unnest(public.disciplina_coordenacao()) x where x is distinct from p.registro and x is distinct from p.aberto_por and x is distinct from p.conversa_por
     and x <> all(public.disciplina_direcao()) and not exists (select 1 from disciplina_pontos q where q.processo_id = p.id and q.apontado_por = x)) $$;
create or replace function public.disciplina_julgadores(p public.disciplina_processos)
returns integer[] language sql stable security definer set search_path = public as $$
  select array(select x from unnest(public.disciplina_direcao()) x where x is distinct from p.registro and x is distinct from p.decidido_por) $$;

create or replace function public.disciplina_cartao(p_gid integer, p_origem_id text, p_titulo text, p_descricao text)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v_seq integer; v_cod text; v_id uuid;
begin
  if p_gid is null then return null; end if;
  select id into v_id from atividades where origem_tipo = 'disciplina' and origem_id = p_origem_id;
  if v_id is not null then return v_id; end if;
  perform pg_advisory_xact_lock(hashtext('atividade_seq'), p_gid);
  select coalesce(max(seq), 0) + 1 into v_seq from atividades where grupo_id = p_gid;
  select prefixo || '-' || v_seq::text into v_cod from grupos where id = p_gid;
  insert into atividades (codigo, grupo_id, seq, titulo, descricao, status, prioridade, criado_por, ordem, origem_tipo, origem_id)
  values (v_cod, p_gid, v_seq, left(p_titulo, 300), p_descricao, 'a_fazer', 'alta', public.portal_registro_atual(), extract(epoch from now()), 'disciplina', p_origem_id) returning id into v_id;
  insert into atividade_seguidores (atividade_id, registro) select v_id, x from unnest(public.grupo_ativos(p_gid)) x on conflict do nothing;
  insert into atividade_log (atividade_id, registro, tipo, campo, para) values (v_id, public.portal_registro_atual(), 'criou', 'disciplina', v_cod);
  perform public.notificar(array(select x from unnest(public.grupo_ativos(p_gid)) x where not public.ausencia_em(x, now())), 'pessoal_ocorrencia', v_cod || ', ' || left(p_titulo, 160), null, '#/atividades/card/' || v_cod);
  return v_id;
end $$;
create or replace function public.disciplina_evento(p_processo uuid, p_texto text)
returns void language sql volatile security definer set search_path = public as $$ insert into disciplina_eventos (processo_id, autor, texto) values (p_processo, public.portal_registro_atual(), left(p_texto, 1000)) $$;
create or replace function public.disciplina_origem(p_origem text)
returns text language sql immutable as $$ select case p_origem when 'falta_reuniao' then 'Falta à reunião geral' when 'sinalizacao' then 'Sinalização no reporte' else 'Advertência' end $$;
create or replace function public.disciplina_cinco_dias(p_reg integer)
returns timestamptz language sql stable security definer set search_path = public as $$ select public.acomp_prazo_da_ausencia(public.acomp_ts((public.horas_uteis(now(), 120) at time zone 'America/Sao_Paulo')::date, '23:59'), p_reg) $$;

-- ============================================================
-- 2. DO PONTO AO PROCESSO
-- ============================================================
create or replace function public.disciplina_abrir(p_reg integer, p_motivo text, p_categoria text, p_motivos text, p_por integer)
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare v disciplina_processos; n text := public.membro_nome(p_reg); d text;
begin
  insert into disciplina_processos (registro, motivo, categoria, motivos, aberto_por, defesa_ate) values (p_reg, p_motivo, p_categoria, p_motivos, p_por, public.disciplina_cinco_dias(p_reg)) returning * into v;
  d := 'Os motivos, os prazos e as decisões ficam no processo: #/acompanhamento/processo/' || v.id;
  update disciplina_processos set cartoes = array_remove(array[public.disciplina_cartao(public.grupo_pessoal(), v.id || ':pessoal', 'Processo disciplinar: ' || n, 'Conduzir o processo. ' || d),
                                                               public.disciplina_cartao(public.grupo_por_nome('NRO_COORD_OFFICE'), v.id || ':coord', 'Processo disciplinar: ' || n, 'Acompanhar e decidir. ' || d)], null) where id = v.id;
  perform public.disciplina_evento(v.id, 'Processo aberto. Defesa até ' || public.acomp_quando(v.defesa_ate) || '.');
  perform public.notificar(array[p_reg], 'acomp_ocorrencia', 'Processo disciplinar aberto', 'Leia os motivos e envie a sua defesa até ' || public.acomp_quando(v.defesa_ate) || '.', '#/acompanhamento/processo/' || v.id);
  perform public.registrar_ato('ocorrencia', 'abriu', 'Processo disciplinar de ' || n, p_reg, null, null, jsonb_build_object('processo_id', v.id, 'motivo', p_motivo));
  return v.id;
end $$;

-- Dois pontos valendo, com até 60 dias entre os fatos, abrem o processo.
-- O que já entrou num processo não conta de novo; o contestado espera a decisão.
create or replace function public.disciplina_avaliar(p_reg integer)
returns text language plpgsql volatile security definer set search_path = public as $$
declare v disciplina_processos; q disciplina_pontos; v_ids uuid[]; v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('disciplina'), p_reg);
  select * into v from disciplina_processos where registro = p_reg and estado not in ('arquivado', 'encerrado') for update;
  if found then
    v_ids := array(select id from disciplina_pontos where registro = p_reg and estado = 'valendo' and processo_id is null and criado_em >= v.aberto_em);
    if v_ids = '{}' then return 'nada'; end if;
    update disciplina_pontos set processo_id = v.id where id = any(v_ids);
    if v.estado = 'plano' then
      update disciplina_processos set estado = 'decisao', decisao = null, decidido_por = null, decidido_em = null, decisao_motivos = null, atraso_em = null, decidir_ate = public.horas_uteis(now(), 240) where id = v.id returning * into v;
      perform public.disciplina_evento(v.id, 'Nova ocorrência durante o plano. O processo volta à decisão.');
      perform public.notificar(public.disciplina_decisores(v), 'acomp_ocorrencia', 'Processo disciplinar para decidir', public.membro_nome(p_reg) || ', até ' || public.acomp_quando(v.decidir_ate) || '.', '#/acompanhamento/processo/' || v.id);
      return 'decisao';
    end if;
    perform public.disciplina_evento(v.id, 'Nova ocorrência juntada ao processo.');
    return 'juntou';
  end if;
  select b.* into q from disciplina_pontos b where b.registro = p_reg and b.estado = 'valendo' and b.processo_id is null and b.fato_em > now() - interval '60 days'
     and exists (select 1 from disciplina_pontos a where a.registro = p_reg and a.id <> b.id and a.estado = 'valendo' and a.processo_id is null and a.fato_em <= b.fato_em and a.fato_em >= b.fato_em - interval '60 days')
   order by b.fato_em desc limit 1;
  if not found then return 'nada'; end if;
  v_id := public.disciplina_abrir(p_reg, 'pontos', null, null, null);
  update disciplina_pontos set processo_id = v_id where registro = p_reg and estado = 'valendo' and processo_id is null and fato_em between q.fato_em - interval '60 days' and q.fato_em;
  return 'abriu';
end $$;

create or replace function public.disciplina_pontuar(p_origem text, p_origem_id text, p_reg integer, p_fato timestamptz, p_relato text, p_por integer, p_resposta text default null)
returns text language plpgsql volatile security definer set search_path = public as $$
declare q disciplina_pontos; v text; c uuid; n text := public.membro_nome(p_reg); g integer := (select gestor_registro from membros where registro = p_reg); v_rec boolean;
begin
  perform pg_advisory_xact_lock(hashtext('disciplina'), p_reg);
  insert into disciplina_pontos (origem, origem_id, registro, fato_em, relato, apontado_por, resposta, contestar_ate) values (p_origem, p_origem_id, p_reg, p_fato, left(btrim(p_relato), 4000), p_por, nullif(left(btrim(p_resposta), 4000), ''), public.disciplina_cinco_dias(p_reg))
  on conflict (origem, origem_id) do nothing returning * into q;
  if q.id is null then return 'repetido'; end if;
  perform public.registrar_ato('ocorrencia', 'registrou', format('%s: %s', public.disciplina_origem(p_origem), n), p_reg, null, null, jsonb_build_object('ponto_id', q.id));
  v := public.disciplina_avaliar(p_reg);
  if v <> 'nada' then return v; end if;          -- o aviso do processo já diz tudo
  perform public.notificar(array[p_reg], 'acomp_ocorrencia', 'Ocorrência: ' || lower(left(public.disciplina_origem(p_origem), 1)) || substr(public.disciplina_origem(p_origem), 2),
    'Vale até ' || public.data_por_extenso(p_fato + interval '60 days') || '. Você pode contestar até ' || public.acomp_quando(q.contestar_ate) || '.', '#/acompanhamento/ocorrencias');
  if p_fato < now() - interval '60 days' then return 'historico'; end if;
  if g is not null and public.membro_na_equipe((select status from membros where registro = g)) then
    perform public.notificar(array[g], 'pessoal_ocorrencia', 'Ocorrência de ' || n, 'Converse com a pessoa e registre o que vocês combinaram.', '#/acompanhamento/ocorrencias'); end if;
  -- um cartão do PMO por pessoa a cada 30 dias
  v_rec := exists (select 1 from disciplina_pontos x join atividades a on a.id = x.cartao where x.registro = p_reg and x.id <> q.id and a.criado_em > now() - interval '30 days');
  if v_rec then return 'pmo_recente'; end if;
  c := public.disciplina_cartao(public.grupo_por_nome('NRO_PMO'), q.id || ':pmo', 'Acompanhamento de compromisso: ' || n, public.disciplina_origem(p_origem) || ', ' || public.data_por_extenso(p_fato) || '.' || E'\n\n' || 'Agendar uma conversa sobre o compromisso com a equipe e perguntar se há intenção de permanecer.');
  update disciplina_pontos set cartao = c where id = q.id;
  return case when c is null then 'sem_grupo' else 'pmo' end;
end $$;

-- Anular um ponto: se o processo ficou com menos de dois, ele é arquivado,
-- e o ponto que sobrou volta a contar sozinho até a data dele.
create or replace function public.disciplina_anular(p_ponto uuid, p_motivo text)
returns void language plpgsql volatile security definer set search_path = public as $$
declare q disciplina_pontos; v disciplina_processos;
begin
  update disciplina_pontos set estado = 'anulado', decisao = left(btrim(p_motivo), 2000), decidido_por = public.portal_registro_atual(), decidido_em = now() where id = p_ponto and estado <> 'anulado' returning * into q;
  if q.id is null then return; end if;
  perform public.notificar(array[q.registro], 'acomp_ocorrencia', 'Ocorrência anulada', 'Ela não conta mais.', '#/acompanhamento/ocorrencias');
  select * into v from disciplina_processos where id = q.processo_id and motivo = 'pontos' and estado in ('defesa', 'decisao', 'plano', 'recurso') for update;
  if not found or (select count(*) from disciplina_pontos where processo_id = v.id and estado = 'valendo') >= 2 then return; end if;
  update disciplina_processos set estado = 'arquivado', encerrado_em = now() where id = v.id;
  update disciplina_pontos set processo_id = null where processo_id = v.id and estado = 'valendo';
  perform public.disciplina_evento(v.id, 'Processo arquivado: uma das ocorrências foi anulada.');
  perform public.notificar(array[v.registro], 'acomp_ocorrencia', 'Processo disciplinar arquivado', 'Uma das ocorrências foi anulada.', '#/acompanhamento/processo/' || v.id);
end $$;

-- ---------- a sinalização do reporte passa a valer ponto ----------
create or replace function public.reporte_sinalizacao_processar(p_reporte uuid, p_registro integer, p_relato text, p_quando timestamptz default now())
returns text language plpgsql security definer set search_path = public as $$
declare r reportes; v_id uuid; v_cont boolean; v_ef text;
begin
  select * into r from reportes where id = p_reporte;
  perform pg_advisory_xact_lock(hashtext('reporte_sinalizacao'), p_registro);
  -- um fato, um ponto: uma sinalização contável por pessoa e ciclo
  v_cont := not exists (select 1 from reporte_sinalizacoes where registro = p_registro and ciclo_id = r.ciclo_id and contavel);
  insert into reporte_sinalizacoes (registro, ciclo_id, reporte_id, autor, relato, conversa_confirmada, contavel, criada_em)
  values (p_registro, r.ciclo_id, r.id, r.autor, btrim(p_relato), true, v_cont, p_quando) on conflict (reporte_id, registro) do nothing returning id into v_id;
  if v_id is null then return 'repetido'; end if;
  if v_cont then v_ef := public.disciplina_pontuar('sinalizacao', v_id::text, p_registro, p_quando, p_relato, r.autor); end if;
  v_ef := case when not v_cont or v_ef in ('juntou', 'historico') then 'historico' when v_ef in ('abriu', 'decisao') then 'offboarding' else v_ef end;
  update reporte_sinalizacoes set efeito = v_ef where id = v_id;
  return v_ef;
end $$;
revoke execute on function public.reporte_sinalizacao_processar(uuid, integer, text, timestamptz) from public, anon, authenticated;

-- as sinalizações que já existem valem pela data delas; nenhuma abre processo agora
insert into public.disciplina_pontos (origem, origem_id, registro, fato_em, relato, apontado_por, contestar_ate)
select 'sinalizacao', s.id::text, s.registro, s.criada_em, s.relato, s.autor, public.horas_uteis(now(), 120) from public.reporte_sinalizacoes s
 where s.contavel and s.efeito <> 'offboarding' and not exists (select 1 from public.migracoes where id = '3.1.0_2_processo_disciplinar')
on conflict (origem, origem_id) do nothing;

-- ============================================================
-- 3. O QUE CADA UM FAZ
-- ============================================================
-- p: {registro, fato_em, relato, resposta, ouvida, grave, categoria}
create or replace function public.disciplina_registrar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_eu integer := public.portal_registro_atual(); v_reg integer := nullif(p ->> 'registro', '')::integer; v_fato date := nullif(p ->> 'fato_em', '')::date; v_rel text := nullif(btrim(p ->> 'relato'), ''); v uuid; v_cat text := nullif(p ->> 'categoria', '');
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_reg = v_eu then return jsonb_build_object('status', 'proprio'); end if;
  if not exists (select 1 from membros where registro = v_reg and public.membro_na_equipe(status)) then return jsonb_build_object('status', 'invalido', 'campo', 'registro'); end if;
  if v_fato is null or v_fato > public.acomp_hoje() then return jsonb_build_object('status', 'invalido', 'campo', 'fato_em'); end if;
  if v_rel is null or length(v_rel) < 20 then return jsonb_build_object('status', 'invalido', 'campo', 'relato'); end if;
  if coalesce((p ->> 'grave')::boolean, false) then
    if v_cat is null or v_cat not in ('assedio', 'violencia', 'sigilo', 'fraude', 'dano') then return jsonb_build_object('status', 'invalido', 'campo', 'categoria'); end if;
    perform pg_advisory_xact_lock(hashtext('disciplina'), v_reg);
    select id into v from disciplina_processos where registro = v_reg and estado not in ('arquivado', 'encerrado');
    if v is not null then return jsonb_build_object('status', 'ja_aberto', 'processo_id', v); end if;
    return jsonb_build_object('status', 'ok', 'processo_id', public.disciplina_abrir(v_reg, 'grave', v_cat, left(v_rel, 8000), v_eu));
  end if;
  if not coalesce((p ->> 'ouvida')::boolean, false) then return jsonb_build_object('status', 'invalido', 'campo', 'ouvida'); end if;
  return jsonb_build_object('status', 'ok', 'efeito', public.disciplina_pontuar('advertencia', gen_random_uuid()::text, v_reg, public.acomp_ts(v_fato, '12:00'), v_rel, v_eu, p ->> 'resposta'));
end $$;

create or replace function public.disciplina_ponto_acao(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); q disciplina_pontos; v_ac text := p ->> 'acao'; v_t text := nullif(btrim(p ->> 'texto'), '');
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into q from disciplina_pontos where id::text = p ->> 'id' for update;
  if not found or not (q.registro = v_eu or public.acomp_gere() or exists (select 1 from membros where registro = q.registro and gestor_registro = v_eu)) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_t is null then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva o texto.'); end if;
  if v_ac = 'contestar' then
    if q.registro <> v_eu then return jsonb_build_object('status', 'sem_permissao'); end if;
    if q.estado <> 'valendo' or q.contestacao is not null or q.processo_id is not null or now() > q.contestar_ate then return jsonb_build_object('status', 'encerrado'); end if;
    update disciplina_pontos set estado = 'contestado', contestacao = left(v_t, 4000), contestado_em = now() where id = q.id;
    perform public.notificar(public.acomp_pessoal(), 'pessoal_ocorrencia', 'Ocorrência contestada', public.membro_nome(v_eu) || ' contestou uma ocorrência.', '#/acompanhamento/ocorrencias');
  elsif v_ac in ('manter', 'anular') then
    if not public.acomp_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
    if q.registro = v_eu or q.apontado_por = v_eu and v_ac = 'manter' then return jsonb_build_object('status', 'proprio'); end if;
    if v_ac = 'anular' then
      if q.estado = 'anulado' then return jsonb_build_object('status', 'encerrado'); end if;
      perform public.disciplina_anular(q.id, v_t);
    else
      if q.estado <> 'contestado' then return jsonb_build_object('status', 'encerrado'); end if;
      update disciplina_pontos set estado = 'valendo', decisao = left(v_t, 2000), decidido_por = v_eu, decidido_em = now() where id = q.id;
      perform public.notificar(array[q.registro], 'acomp_ocorrencia', 'Ocorrência mantida', 'O Depto. de Pessoal respondeu à sua contestação.', '#/acompanhamento/ocorrencias');
      perform public.disciplina_avaliar(q.registro);
    end if;
    perform public.registrar_ato('ocorrencia', case v_ac when 'manter' then 'manteve' else 'anulou' end, format('%s: %s', public.disciplina_origem(q.origem), public.membro_nome(q.registro)), q.registro, null, null, jsonb_build_object('ponto_id', q.id));
  elsif v_ac = 'acordo' then
    if q.registro = v_eu then return jsonb_build_object('status', 'sem_permissao'); end if;
    update disciplina_pontos set acordo = left(v_t, 4000), acordo_em = now(), acordo_por = v_eu where id = q.id;
    perform public.notificar(array[q.registro], 'pessoal_ocorrencia', 'Acordo registrado', 'Veja o que ficou combinado com ' || public.membro_nome(v_eu) || '.', '#/acompanhamento/ocorrencias');
  else return jsonb_build_object('status', 'invalido', 'campo', 'acao'); end if;
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.disciplina_para_decisao(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v disciplina_processos;
begin
  update disciplina_processos set estado = 'decisao', decidir_ate = public.horas_uteis(now(), 240), atraso_em = null where id = p_id and estado = 'defesa' returning * into v;
  if v.id is null then return; end if;
  perform public.notificar(public.disciplina_decisores(v), 'acomp_ocorrencia', 'Processo disciplinar para decidir', public.membro_nome(v.registro) || ', até ' || public.acomp_quando(v.decidir_ate) || '.', '#/acompanhamento/processo/' || v.id);
end $$;
-- a decisão de desligar ficou firme: agora é o Pessoal que abre a saída
create or replace function public.disciplina_firmar(p_id uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
declare v disciplina_processos;
begin
  update disciplina_processos set estado = 'desligamento' where id = p_id and estado = 'recurso' returning * into v;
  if v.id is null then return; end if;
  perform public.disciplina_evento(v.id, 'Desligamento confirmado. O Depto. de Pessoal combina a saída.');
  perform public.notificar(array[v.registro], 'acomp_ocorrencia', 'Desligamento confirmado', 'O Depto. de Pessoal vai falar com você sobre a saída.', '#/acompanhamento/processo/' || v.id);
  perform public.notificar(array(select x from unnest(public.acomp_pessoal()) x where x <> v.registro), 'acomp_ocorrencia', 'Abrir a saída de ' || public.membro_nome(v.registro), 'O desligamento foi confirmado.', '#/acompanhamento/processo/' || v.id);
end $$;

create or replace function public.disciplina_processo_acao(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); v disciplina_processos; v_ac text := p ->> 'acao'; v_t text := nullif(btrim(p ->> 'texto'), ''); v_d text := p ->> 'decisao'; v_h text := '#/acompanhamento/processo/' || (p ->> 'id'); v_n text; v_rec boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into v from disciplina_processos where id::text = p ->> 'id' for update;
  if not found or not (v.registro = v_eu or public.acomp_gere() or v_eu = any(public.disciplina_coordenacao() || public.disciplina_direcao())) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_n := public.membro_nome(v.registro);
  if v_ac = 'defender' then
    if v.registro <> v_eu and not public.acomp_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
    if v.estado <> 'defesa' or v.defesa is not null then return jsonb_build_object('status', 'encerrado'); end if;
    if v_t is null then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva o texto.'); end if;
    v_rec := coalesce((p ->> 'conversa')::boolean, false);
    update disciplina_processos set defesa = left(v_t, 12000), defesa_em = now(), defesa_anotada_por = case when v.registro <> v_eu then v_eu end, conversa_pedida = v_rec where id = v.id;
    perform public.disciplina_evento(v.id, case when v.registro = v_eu then 'Defesa enviada.' else 'Defesa recebida por outro meio e anotada pelo Depto. de Pessoal.' end || case when v_rec then ' Conversa pedida.' else '' end);
    if v_rec then perform public.notificar(array(select x from unnest(public.acomp_pessoal()) x where x <> v.registro), 'acomp_ocorrencia', 'Conversa pedida: ' || v_n, 'Marque a conversa do processo disciplinar.', v_h);
    else perform public.disciplina_para_decisao(v.id); end if;
  elsif v_ac = 'conversa' then
    if not public.acomp_gere() or v.registro = v_eu then return jsonb_build_object('status', 'sem_permissao'); end if;
    if v.estado not in ('defesa', 'decisao') then return jsonb_build_object('status', 'encerrado'); end if;
    if v_t is null then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva o texto.'); end if;
    update disciplina_processos set conversa = left(v_t, 8000), conversa_em = now(), conversa_por = v_eu where id = v.id;
    perform public.disciplina_evento(v.id, 'Conversa registrada.');
    if v.defesa is not null then perform public.disciplina_para_decisao(v.id); end if;
  elsif v_ac = 'decidir' then
    if not v_eu = any(public.disciplina_decisores(v)) then return jsonb_build_object('status', 'sem_permissao'); end if;
    if v.estado <> 'decisao' then return jsonb_build_object('status', 'encerrado'); end if;
    if v_d not in ('arquivar', 'plano', 'desligar') then return jsonb_build_object('status', 'invalido', 'campo', 'decisao'); end if;
    if v_t is null or length(v_t) < 20 then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva pelo menos 20 caracteres.'); end if;
    if v_d = 'plano' and nullif(btrim(p ->> 'plano'), '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'plano'); end if;
    update disciplina_processos set decisao = v_d, decisao_motivos = left(v_t, 8000), decidido_por = v_eu, decidido_em = now(), atraso_em = null, lembrete_em = null,
      estado = case v_d when 'arquivar' then 'arquivado' when 'plano' then 'plano' else 'recurso' end, encerrado_em = case when v_d = 'arquivar' then now() end,
      plano = case when v_d = 'plano' then left(btrim(p ->> 'plano'), 8000) end, plano_ate = case when v_d = 'plano' then public.acomp_ts(public.acomp_hoje() + 30, '23:59') end,
      recurso_ate = case when v_d = 'desligar' then public.disciplina_cinco_dias(v.registro) end where id = v.id returning * into v;
    perform public.disciplina_evento(v.id, case v_d when 'arquivar' then 'Decisão: arquivar.' when 'plano' then 'Decisão: plano até ' || public.data_por_extenso(v.plano_ate) || '.' else 'Decisão: desligar. Recurso até ' || public.acomp_quando(v.recurso_ate) || '.' end);
    perform public.notificar(array[v.registro], 'acomp_ocorrencia', case v_d when 'arquivar' then 'Processo disciplinar arquivado' when 'plano' then 'Plano de 30 dias' else 'Decisão: desligamento' end,
      case v_d when 'arquivar' then 'As ocorrências deste processo não contam mais.' when 'plano' then 'Veja o que ficou combinado até ' || public.data_por_extenso(v.plano_ate) || '.' else 'Você pode recorrer até ' || public.acomp_quando(v.recurso_ate) || '.' end, v_h);
    perform public.notificar(array(select x from unnest(public.acomp_pessoal()) x where x <> v.registro), 'pessoal_ocorrencia', 'Processo disciplinar decidido: ' || v_n, null, v_h);
    perform public.registrar_ato('ocorrencia', 'decidiu', format('Processo disciplinar de %s: %s', v_n, v_d), v.registro, null, null, jsonb_build_object('processo_id', v.id));
  elsif v_ac = 'recorrer' then
    if v.registro <> v_eu and not public.acomp_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
    if v.estado <> 'recurso' or v.recurso is not null or now() > v.recurso_ate then return jsonb_build_object('status', 'encerrado'); end if;
    if v_t is null then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva o texto.'); end if;
    update disciplina_processos set recurso = left(v_t, 12000), recurso_em = now() where id = v.id returning * into v;
    perform public.disciplina_evento(v.id, 'Recurso enviado.');
    perform public.notificar(public.disciplina_julgadores(v), 'acomp_ocorrencia', 'Recurso para julgar: ' || v_n, 'Um desligamento espera a sua decisão.', v_h);
  elsif v_ac = 'julgar' then
    if not v_eu = any(public.disciplina_julgadores(v)) then return jsonb_build_object('status', 'sem_permissao'); end if;
    if v.estado <> 'recurso' or v.recurso is null then return jsonb_build_object('status', 'encerrado'); end if;
    if v_d not in ('arquivar', 'plano', 'desligar') then return jsonb_build_object('status', 'invalido', 'campo', 'decisao'); end if;
    if v_t is null or length(v_t) < 20 then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva pelo menos 20 caracteres.'); end if;
    if v_d = 'plano' and nullif(btrim(p ->> 'plano'), '') is null then return jsonb_build_object('status', 'invalido', 'campo', 'plano'); end if;
    update disciplina_processos set recurso_decisao = v_d, recurso_motivos = left(v_t, 8000), recurso_por = v_eu, recurso_decidido_em = now(),
      estado = case v_d when 'arquivar' then 'arquivado' when 'plano' then 'plano' else estado end, encerrado_em = case when v_d = 'arquivar' then now() end,
      plano = case when v_d = 'plano' then left(btrim(p ->> 'plano'), 8000) else plano end, plano_ate = case when v_d = 'plano' then public.acomp_ts(public.acomp_hoje() + 30, '23:59') else plano_ate end where id = v.id returning * into v;
    perform public.disciplina_evento(v.id, case v_d when 'arquivar' then 'Recurso aceito: processo arquivado.' when 'plano' then 'Recurso aceito em parte: plano até ' || public.data_por_extenso(v.plano_ate) || '.' else 'Recurso recusado.' end);
    if v_d = 'desligar' then perform public.disciplina_firmar(v.id);
    else perform public.notificar(array[v.registro], 'acomp_ocorrencia', 'Recurso aceito', case v_d when 'arquivar' then 'O processo foi arquivado.' else 'Veja o plano combinado até ' || public.data_por_extenso(v.plano_ate) || '.' end, v_h); end if;
    perform public.registrar_ato('ocorrencia', 'julgou', format('Recurso de %s: %s', v_n, v_d), v.registro, null, null, jsonb_build_object('processo_id', v.id));
  else return jsonb_build_object('status', 'invalido', 'campo', 'acao'); end if;
  return jsonb_build_object('status', 'ok');
end $$;

-- ============================================================
-- 4. O QUE CADA UM VÊ
-- ============================================================
create or replace function public.disciplina_ponto_json(q public.disciplina_pontos)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', q.id, 'pessoa', public.pessoa_json(q.registro), 'origem', q.origem, 'nome', public.disciplina_origem(q.origem), 'fato_em', q.fato_em, 'vale_ate', q.fato_em + interval '60 days', 'relato', q.relato, 'resposta', q.resposta,
    'por', public.membro_nome(q.apontado_por), 'situacao', case when q.estado <> 'valendo' then q.estado when q.processo_id is not null then 'no_processo' when q.fato_em <= now() - interval '60 days' then 'venceu' else 'valendo' end,
    'contestar_ate', q.contestar_ate, 'contestacao', q.contestacao, 'contestado_em', q.contestado_em, 'decisao', q.decisao, 'decidido_em', q.decidido_em, 'acordo', q.acordo, 'acordo_em', q.acordo_em, 'acordo_por', public.membro_nome(q.acordo_por), 'processo_id', q.processo_id,
    'pode', jsonb_build_object('contestar', q.registro = public.portal_registro_atual() and q.estado = 'valendo' and q.contestacao is null and q.processo_id is null and now() <= q.contestar_ate,
                               'decidir', q.estado = 'contestado' and public.acomp_gere() and q.registro <> public.portal_registro_atual(), 'anular', q.estado <> 'anulado' and public.acomp_gere() and q.registro <> public.portal_registro_atual(),
                               'acordo', q.registro <> public.portal_registro_atual() and q.estado <> 'anulado')) $$;
create or replace function public.disciplina_resumo(v public.disciplina_processos)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', v.id, 'pessoa', public.pessoa_json(v.registro), 'motivo', v.motivo, 'categoria', v.categoria, 'estado', v.estado, 'aberto_em', v.aberto_em, 'encerrado_em', v.encerrado_em, 'decisao', coalesce(v.recurso_decisao, v.decisao),
    'prazo', case v.estado when 'defesa' then v.defesa_ate when 'decisao' then v.decidir_ate when 'plano' then v.plano_ate when 'recurso' then case when v.recurso is null then v.recurso_ate end end, 'recorreu', v.recurso is not null) $$;

create or replace function public.disciplina_painel()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); v_g boolean; v_c boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_g := public.acomp_gere(); v_c := v_eu = any(public.disciplina_coordenacao() || public.disciplina_direcao());
  return jsonb_build_object('status', 'ok', 'gere', v_g, 'coordena', v_c,
    'meus', coalesce((select jsonb_agg(public.disciplina_ponto_json(q) order by q.fato_em desc) from disciplina_pontos q where q.registro = v_eu), '[]'::jsonb),
    'meus_processos', coalesce((select jsonb_agg(public.disciplina_resumo(v) order by v.aberto_em desc) from disciplina_processos v where v.registro = v_eu), '[]'::jsonb),
    -- o gestor direto vê o que vale agora, para combinar o acordo
    'equipe', coalesce((select jsonb_agg(public.disciplina_ponto_json(q) order by q.fato_em desc) from disciplina_pontos q join membros m on m.registro = q.registro and m.gestor_registro = v_eu where q.estado <> 'anulado' and (q.fato_em > now() - interval '60 days' or q.processo_id is not null)), '[]'::jsonb),
    'pontos', case when v_g then coalesce((select jsonb_agg(public.disciplina_ponto_json(q) order by q.estado = 'contestado' desc, q.fato_em desc) from (select * from disciplina_pontos x where x.registro <> v_eu order by x.fato_em desc limit 300) q), '[]'::jsonb) end,
    'processos', case when v_g or v_c then coalesce((select jsonb_agg(public.disciplina_resumo(v) || jsonb_build_object('minha_vez', v.estado = 'decisao' and v_eu = any(public.disciplina_decisores(v)) or v.estado = 'recurso' and v.recurso is not null and v_eu = any(public.disciplina_julgadores(v)))
        order by v.estado in ('arquivado', 'encerrado'), v.aberto_em desc) from disciplina_processos v where v.registro <> v_eu), '[]'::jsonb) end);
end $$;

create or replace function public.disciplina_processo(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); v disciplina_processos; v_g boolean; v_dec integer[]; v_jul integer[];
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into v from disciplina_processos where id::text = p_id; v_g := public.acomp_gere();
  if v.id is null or not (v.registro = v_eu or v_g or v_eu = any(public.disciplina_coordenacao() || public.disciplina_direcao())) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_dec := public.disciplina_decisores(v); v_jul := public.disciplina_julgadores(v);
  return jsonb_build_object('status', 'ok', 'processo', public.disciplina_resumo(v) || jsonb_build_object('motivos', v.motivos, 'defesa_ate', v.defesa_ate, 'defesa', v.defesa, 'defesa_em', v.defesa_em, 'defesa_anotada', v.defesa_anotada_por is not null, 'conversa_pedida', v.conversa_pedida, 'conversa', v.conversa, 'conversa_em', v.conversa_em,
      'decidir_ate', v.decidir_ate, 'decisao_1', v.decisao, 'decisao_motivos', v.decisao_motivos, 'decidido_por', public.membro_nome(v.decidido_por), 'decidido_em', v.decidido_em, 'plano', v.plano, 'plano_ate', v.plano_ate,
      'recurso_ate', v.recurso_ate, 'recurso', v.recurso, 'recurso_em', v.recurso_em, 'recurso_decisao', v.recurso_decisao, 'recurso_motivos', v.recurso_motivos, 'recurso_por', public.membro_nome(v.recurso_por), 'recurso_decidido_em', v.recurso_decidido_em, 'jornada_id', v.jornada_id),
    'pontos', coalesce((select jsonb_agg(public.disciplina_ponto_json(q) order by q.fato_em) from disciplina_pontos q where q.processo_id = v.id), '[]'::jsonb),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('texto', e.texto, 'em', e.em, 'por', public.membro_nome(e.autor)) order by e.em, e.id) from disciplina_eventos e where e.processo_id = v.id), '[]'::jsonb),
    'decide', public.pessoas_json(v_dec), 'julga', public.pessoas_json(v_jul), 'sou_eu', v.registro = v_eu,
    'pode', jsonb_build_object('defender', v.estado = 'defesa' and v.defesa is null and (v.registro = v_eu or v_g), 'conversa', v_g and v.registro <> v_eu and v.estado in ('defesa', 'decisao'), 'decidir', v.estado = 'decisao' and v_eu = any(v_dec),
      'recorrer', v.estado = 'recurso' and v.recurso is null and now() <= v.recurso_ate and (v.registro = v_eu or v_g), 'julgar', v.estado = 'recurso' and v.recurso is not null and v_eu = any(v_jul), 'saida', v.estado = 'desligamento' and v_g and v.registro <> v_eu));
end $$;

-- ============================================================
-- 5. A ROTINA: SÓ PRAZO E AVISO
-- ============================================================
create or replace function public.disciplina_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v disciplina_processos; n integer := 0; v_pr timestamptz;
begin
  for v in select * from disciplina_processos where estado not in ('arquivado', 'encerrado') order by aberto_em for update skip locked loop
    if not public.membro_na_equipe((select status from membros where registro = v.registro)) then
      update disciplina_processos set estado = 'encerrado', encerrado_em = now(), jornada_id = coalesce(jornada_id, (select j.id from jornadas j where j.registro = v.registro and j.tipo = 'saida' order by j.criado_em desc limit 1)) where id = v.id;
      perform public.disciplina_evento(v.id, 'Processo encerrado: a pessoa saiu da equipe.'); n := n + 1; continue;
    end if;
    v_pr := case v.estado when 'defesa' then public.acomp_prazo_da_ausencia(v.defesa_ate, v.registro) when 'recurso' then case when v.recurso is null then public.acomp_prazo_da_ausencia(v.recurso_ate, v.registro) end when 'decisao' then v.decidir_ate when 'plano' then v.plano_ate end;
    if v.estado in ('defesa', 'recurso') and v_pr is distinct from (case v.estado when 'defesa' then v.defesa_ate else v.recurso_ate end) and v_pr is not null then
      update disciplina_processos set defesa_ate = case when estado = 'defesa' then v_pr else defesa_ate end, recurso_ate = case when estado = 'recurso' then v_pr else recurso_ate end where id = v.id; end if;
    if v.estado in ('defesa', 'recurso') and v.lembrete_em is null and v_pr > now() and v_pr < now() + interval '24 hours' and not (v.estado = 'defesa' and v.defesa is not null) then
      update disciplina_processos set lembrete_em = now() where id = v.id;
      perform public.notificar(array[v.registro], 'acomp_ocorrencia', case v.estado when 'defesa' then 'Último dia para a sua defesa' else 'Último dia para o seu recurso' end, 'O prazo é ' || public.acomp_quando(v_pr) || '.', '#/acompanhamento/processo/' || v.id);
    end if;
    if v_pr is null or v_pr > now() then continue; end if;
    case v.estado
      when 'defesa' then
        -- com conversa pedida e ainda não feita, o processo espera por ela
        if v.conversa_pedida and v.conversa is null then
          if v.atraso_em is null then update disciplina_processos set atraso_em = now() where id = v.id; perform public.notificar(array(select x from unnest(public.acomp_pessoal()) x where x <> v.registro), 'acomp_ocorrencia', 'Falta a conversa: ' || public.membro_nome(v.registro), 'O processo só segue depois dela.', '#/acompanhamento/processo/' || v.id); end if;
          continue; end if;
        if v.defesa is null then perform public.disciplina_evento(v.id, 'O prazo da defesa terminou sem resposta.'); end if;
        perform public.disciplina_para_decisao(v.id);
      when 'recurso' then perform public.disciplina_firmar(v.id);
      when 'plano' then
        update disciplina_processos set estado = 'encerrado', encerrado_em = now() where id = v.id;
        perform public.disciplina_evento(v.id, 'Plano concluído sem nova ocorrência. Processo encerrado.');
        perform public.notificar(array[v.registro], 'acomp_ocorrencia', 'Plano concluído', 'O processo foi encerrado.', '#/acompanhamento/processo/' || v.id);
      when 'decisao' then
        -- decisão atrasada: avisa mais gente, e não decide nada
        if v.atraso_em is not null then continue; end if;
        update disciplina_processos set atraso_em = now() where id = v.id;
        perform public.notificar(array(select distinct x from unnest(public.disciplina_decisores(v) || public.disciplina_direcao()) x where x <> v.registro), 'acomp_ocorrencia', 'Decisão atrasada: ' || public.membro_nome(v.registro), 'O prazo do processo disciplinar terminou.', '#/acompanhamento/processo/' || v.id);
    end case;
    n := n + 1;
  end loop;
  return jsonb_build_object('mudaram', n);
end $$;

do $$ declare f text; n text; begin
  for n in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'disciplina\_%' loop execute format('revoke all on function %s from public, anon, authenticated', n); end loop;
  foreach f in array array['disciplina_registrar(jsonb)', 'disciplina_ponto_acao(jsonb)', 'disciplina_processo_acao(jsonb)', 'disciplina_painel()', 'disciplina_processo(text)'] loop execute format('grant execute on function public.%s to authenticated', f); end loop;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.0_2_processo_disciplinar',
  'SOMA 3.1.0: ocorrências que valem um ponto por 60 dias, processo com dois pontos, defesa, decisão da Coordenação, plano, recurso e desligamento confirmado por gente')
on conflict (id) do nothing;
