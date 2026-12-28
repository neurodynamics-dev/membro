-- ============================================================
-- SOMA 3.1.0 (3 de 6): REUNIÕES GERAIS
--
--   . A data entra como prevista e se confirma até 14 dias antes. A
--     confirmação cria o convite na agenda para o NRO_GERAL, e quem entra
--     no grupo depois também é convidado.
--   . A presença é pelo QR da própria reunião, de 30 minutos antes até o
--     fim, no endereço dela. No LABBIO, o check-in da entrada também vale.
--   . Na segunda seguinte, quem faltou recebe o pedido de justificativa;
--     na sexta, às 8h, o último aviso; às 23h59, termina o prazo. O
--     Pessoal decide em cinco dias úteis. Se perder esse prazo, a
--     justificativa vale.
--   . Justificativa recusada ou não enviada vira ocorrência (parte 2).
--   . Só conta falta a reunião confirmada com 14 dias ou mais. Nenhuma
--     reunião de antes desta migração entra na conta.
--
-- Traz também o que agenda a PCM: segunda-feira depois da reunião geral.
-- Pré-requisito: 3.1.0_2. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.disciplina_pontuar(text,text,integer,timestamptz,text,integer,text)') is null then raise exception using message = 'Falta aplicar a db/3.1.0_2_processo_disciplinar.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

create table if not exists public.reunioes_gerais (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null default 'Reunião geral',
  data           date not null,
  hora_inicio    time not null,
  hora_fim       time not null,
  local          text,
  no_labbio      boolean not null default true,
  latitude       double precision check (latitude between -90 and 90),
  longitude      double precision check (longitude between -180 and 180),
  raio_m         integer not null default 150 check (raio_m between 30 and 2000),
  estado         text not null default 'prevista' check (estado in ('prevista', 'confirmada', 'realizada', 'cancelada')),
  conta_falta    boolean not null default false,
  evento_id      uuid references public.eventos(id) on delete set null,
  token          uuid not null default gen_random_uuid(),
  lembrete_em    timestamptz,       -- 21 dias antes
  ultimo_em      timestamptz,       -- 15 dias antes
  confirmada_em  timestamptz,
  confirmada_por integer references public.membros(registro) on delete set null,
  apurada_em     timestamptz,
  pedidos_em     timestamptz,
  ultimato_em    timestamptz,
  criada_por     integer references public.membros(registro) on delete set null,
  criada_em      timestamptz not null default now(),
  check (hora_fim > hora_inicio)
);
create unique index if not exists reunioes_gerais_dia on public.reunioes_gerais (data) where estado <> 'cancelada';

create table if not exists public.reuniao_presencas (
  reuniao_id  uuid not null references public.reunioes_gerais(id) on delete cascade,
  registro    integer not null references public.membros(registro) on delete cascade,
  como        text not null check (como in ('qr', 'checkin', 'manual')),
  em          timestamptz not null default now(),
  marcada_por integer references public.membros(registro) on delete set null,
  primary key (reuniao_id, registro)
);
create table if not exists public.reuniao_faltas (
  id           uuid primary key default gen_random_uuid(),
  reuniao_id   uuid not null references public.reunioes_gerais(id) on delete cascade,
  registro     integer not null references public.membros(registro) on delete cascade,
  estado       text not null default 'aguarda' check (estado in ('aguarda', 'pedida', 'enviada', 'aceita', 'recusada', 'nao_enviada', 'presente')),
  texto        text,
  antecipada   boolean not null default false,
  enviada_em   timestamptz,
  prazo        timestamptz,
  decidir_ate  timestamptz,
  decidida_em  timestamptz,
  decidida_por integer references public.membros(registro) on delete set null,
  motivo       text,
  criada_em    timestamptz not null default now(),
  unique (reuniao_id, registro)
);
do $$ declare t text; begin
  foreach t in array array['reunioes_gerais', 'reuniao_presencas', 'reuniao_faltas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

create or replace function public.reuniao_inicio(r public.reunioes_gerais) returns timestamptz language sql immutable as $$ select public.acomp_ts(r.data, r.hora_inicio) $$;
create or replace function public.reuniao_fim(r public.reunioes_gerais) returns timestamptz language sql immutable as $$ select public.acomp_ts(r.data, r.hora_fim) $$;
create or replace function public.reuniao_aberta(r public.reunioes_gerais) returns boolean language sql stable as $$
  select r.estado in ('confirmada', 'realizada') and now() between public.reuniao_inicio(r) - interval '30 minutes' and public.reuniao_fim(r) $$;
-- marca datas e mostra o QR: o Pessoal, a Coordenação, quem dirige e admin.
-- Presença manual e justificativa são só do Pessoal (acomp_gere).
create or replace function public.reuniao_gere()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.conta_ativa() and public.ato_humano() and (public.acomp_gere() or public.papel_atual() = 'admin' or public.portal_registro_atual() = any(public.disciplina_coordenacao() || public.disciplina_direcao())), false) $$;

-- ============================================================
-- 1. AS DATAS
-- ============================================================
create or replace function public.reuniao_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); r reunioes_gerais; a reunioes_gerais; v_ev jsonb; v_lab boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.reuniao_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if nullif(p ->> 'id', '') is not null then
    select * into a from reunioes_gerais where id::text = p ->> 'id' for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if a.estado not in ('prevista', 'confirmada') or public.reuniao_fim(a) < now() then return jsonb_build_object('status', 'encerrado'); end if;
  end if;
  r := a;
  r.titulo := coalesce(nullif(left(btrim(p ->> 'titulo'), 120), ''), a.titulo, 'Reunião geral');
  r.data := coalesce(nullif(p ->> 'data', '')::date, a.data); r.hora_inicio := coalesce(nullif(p ->> 'hora_inicio', '')::time, a.hora_inicio); r.hora_fim := coalesce(nullif(p ->> 'hora_fim', '')::time, a.hora_fim);
  v_lab := coalesce((p ->> 'no_labbio')::boolean, a.no_labbio, true); r.no_labbio := v_lab;
  r.local := case when p ? 'local' then nullif(left(btrim(p ->> 'local'), 200), '') else a.local end;
  r.latitude := case when v_lab then null when p ? 'latitude' then nullif(p ->> 'latitude', '')::double precision else a.latitude end; r.longitude := case when v_lab then null when p ? 'longitude' then nullif(p ->> 'longitude', '')::double precision else a.longitude end;
  r.raio_m := least(greatest(coalesce(nullif(p ->> 'raio_m', '')::integer, a.raio_m, 150), 30), 2000);
  if r.data is null or r.data < public.acomp_hoje() or r.data > public.acomp_hoje() + 550 then return jsonb_build_object('status', 'invalido', 'campo', 'data'); end if;
  if r.hora_inicio is null then return jsonb_build_object('status', 'invalido', 'campo', 'hora_inicio'); end if;
  if r.hora_fim is null or r.hora_fim <= r.hora_inicio then return jsonb_build_object('status', 'invalido', 'campo', 'hora_fim'); end if;
  if not v_lab and r.local is null then return jsonb_build_object('status', 'invalido', 'campo', 'local'); end if;
  if (r.latitude is null) <> (r.longitude is null) or r.latitude not between -90 and 90 or r.longitude not between -180 and 180 then return jsonb_build_object('status', 'invalido', 'campo', 'latitude'); end if;
  if exists (select 1 from reunioes_gerais x where x.data = r.data and x.estado <> 'cancelada' and x.id is distinct from a.id) then return jsonb_build_object('status', 'duplicado', 'campo', 'data'); end if;
  if a.id is null then
    insert into reunioes_gerais (titulo, data, hora_inicio, hora_fim, local, no_labbio, latitude, longitude, raio_m, criada_por) values (r.titulo, r.data, r.hora_inicio, r.hora_fim, r.local, r.no_labbio, r.latitude, r.longitude, r.raio_m, v_eu) returning * into r;
  else
    update reunioes_gerais set titulo = r.titulo, data = r.data, hora_inicio = r.hora_inicio, hora_fim = r.hora_fim, local = r.local, no_labbio = r.no_labbio, latitude = r.latitude, longitude = r.longitude, raio_m = r.raio_m,
      lembrete_em = case when data = r.data then lembrete_em end, ultimo_em = case when data = r.data then ultimo_em end,
      -- remarcada com menos de 14 dias: a presença conta, a falta não
      conta_falta = case when estado = 'confirmada' and (data, hora_inicio) is distinct from (r.data, r.hora_inicio) then conta_falta and r.data - public.acomp_hoje() >= 14 else conta_falta end where id = a.id returning * into r;
    if r.estado = 'confirmada' then
      v_ev := public.reuniao_convite(r.id); if v_ev ->> 'status' <> 'ok' then raise exception 'convite: %', v_ev ->> 'status'; end if;
    end if;
  end if;
  perform public.registrar_ato('reuniao', case when a.id is null then 'criou' else 'mudou' end, r.titulo || ', ' || public.data_por_extenso(r.data));
  return jsonb_build_object('status', 'ok', 'id', r.id, 'conta_falta', r.conta_falta);
end $$;

-- o convite na agenda: criado na confirmação, acompanha cada mudança
create or replace function public.reuniao_convite(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r reunioes_gerais; v_g integer := public.grupo_por_nome('NRO_GERAL'); v jsonb; v_esp integer;
begin
  select * into r from reunioes_gerais where id = p_id;
  -- quem mexe passa a ser quem organiza: a agenda só deixa editar o dono ou a gestão
  if r.evento_id is not null then update eventos set owner_registro = public.portal_registro_atual() where id = r.evento_id; end if;
  v := jsonb_build_object('titulo', r.titulo, 'data', r.data, 'hora_inicio', r.hora_inicio, 'hora_fim', r.hora_fim, 'local', coalesce(r.local, case when r.no_labbio then 'LABBIO' end), 'visibilidade', 'equipe', 'lembretes', '[1440]'::jsonb,
    'descricao', 'A presença é pelo QR da reunião, na entrada, a partir de 30 minutos antes.') || case when r.evento_id is not null then jsonb_build_object('id', r.evento_id) when v_g is null then '{"todos":true}'::jsonb else jsonb_build_object('grupos', jsonb_build_array(v_g)) end;
  v := public.agenda_evento_salvar(v);
  if v ->> 'status' = 'ok' and r.evento_id is null then update reunioes_gerais set evento_id = (v ->> 'id')::uuid where id = r.id; end if;
  return v;
end $$;

create or replace function public.reuniao_acao(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); r reunioes_gerais; v jsonb; v_ac text := p ->> 'acao';
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.reuniao_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into r from reunioes_gerais where id::text = p ->> 'id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_ac = 'confirmar' then
    if r.estado <> 'prevista' or public.reuniao_inicio(r) <= now() then return jsonb_build_object('status', 'encerrado'); end if;
    update reunioes_gerais set estado = 'confirmada', confirmada_em = now(), confirmada_por = public.portal_registro_atual(), conta_falta = data - public.acomp_hoje() >= 14 where id = r.id returning * into r;
    v := public.reuniao_convite(r.id); if v ->> 'status' <> 'ok' then raise exception 'convite: %', v ->> 'status'; end if;
    perform public.pcm_agendar();
  elsif v_ac = 'cancelar' then
    if r.estado not in ('prevista', 'confirmada') or public.reuniao_inicio(r) <= now() then return jsonb_build_object('status', 'encerrado'); end if;
    update reunioes_gerais set estado = 'cancelada' where id = r.id;
    delete from reuniao_faltas where reuniao_id = r.id;
    if r.evento_id is not null then
      update eventos set owner_registro = public.portal_registro_atual() where id = r.evento_id;
      perform public.agenda_evento_excluir(jsonb_build_object('id', r.evento_id)); end if;
    perform public.pcm_agendar();
  else return jsonb_build_object('status', 'invalido', 'campo', 'acao'); end if;
  perform public.registrar_ato('reuniao', case v_ac when 'confirmar' then 'confirmou' else 'cancelou' end, r.titulo || ', ' || public.data_por_extenso(r.data));
  return jsonb_build_object('status', 'ok', 'conta_falta', r.conta_falta, 'convidados', v -> 'convidados');
end $$;

-- ============================================================
-- 2. A PRESENÇA
-- ============================================================
create or replace function public.reuniao_marcar(p_id uuid, p_reg integer, p_como text, p_por integer default null)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare v boolean;
begin
  insert into reuniao_presencas (reuniao_id, registro, como, marcada_por) values (p_id, p_reg, p_como, p_por) on conflict do nothing; v := found;
  update reuniao_faltas set estado = 'presente' where reuniao_id = p_id and registro = p_reg and estado in ('aguarda', 'pedida', 'enviada');
  return v;
end $$;

create or replace function public.reuniao_qr(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); r reunioes_gerais;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.reuniao_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into r from reunioes_gerais where id::text = p_id and estado in ('confirmada', 'realizada');
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'titulo', r.titulo, 'codigo', 'R-' || r.token, 'abre_em', public.reuniao_inicio(r) - interval '30 minutes', 'fecha_em', public.reuniao_fim(r), 'aberta', public.reuniao_aberta(r), 'presentes', (select count(*) from reuniao_presencas where reuniao_id = r.id),
    'confere_local', r.latitude is not null or r.no_labbio);
end $$;

create or replace function public.reuniao_checkin(p_token text, p_lat double precision default null, p_lon double precision default null, p_precisao double precision default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); r reunioes_gerais; c checkin_local; v_lat double precision; v_lon double precision; v_raio integer; v_prec integer; v_dist double precision; v_nome text;
begin
  if auth.uid() is null or not public.conta_ativa() then return jsonb_build_object('status', 'sessao'); end if;
  if v_reg is null then return jsonb_build_object('status', 'sem_vinculo'); end if;
  if not public.ato_humano() then return jsonb_build_object('status', 'so_no_portal'); end if;
  select * into r from reunioes_gerais where token::text = p_token and estado in ('confirmada', 'realizada');
  if not found then return jsonb_build_object('status', 'qr_invalido'); end if;
  if not public.reuniao_aberta(r) then return jsonb_build_object('status', case when now() < public.reuniao_inicio(r) then 'cedo' else 'tarde' end, 'abre_em', public.reuniao_inicio(r) - interval '30 minutes', 'fecha_em', public.reuniao_fim(r)); end if;
  select * into c from checkin_local where id; v_prec := coalesce(c.precisao_max_m, 200);
  if r.latitude is not null then v_lat := r.latitude; v_lon := r.longitude; v_raio := r.raio_m;
  elsif r.no_labbio and c.ativo then v_lat := c.latitude; v_lon := c.longitude; v_raio := greatest(c.raio_m, r.raio_m); end if;
  if v_lat is not null then
    if p_lat is null or p_lon is null or p_lat <> p_lat or p_lon <> p_lon or p_lat not between -90 and 90 or p_lon not between -180 and 180 then return jsonb_build_object('status', 'sem_localizacao'); end if;
    if p_precisao is null or p_precisao <> p_precisao or p_precisao < 0 or p_precisao > v_prec then return jsonb_build_object('status', 'localizacao_imprecisa', 'precisao_max_m', v_prec); end if;
    v_dist := public.distancia_m(v_lat, v_lon, p_lat, p_lon);
    if v_dist - least(p_precisao, 100) > v_raio then return jsonb_build_object('status', 'fora_do_local', 'distancia_m', round(v_dist)::integer, 'raio_m', v_raio); end if;
  end if;
  v_nome := public.membro_nome(v_reg);
  if not public.reuniao_marcar(r.id, v_reg, 'qr') then return jsonb_build_object('status', 'repetido', 'nome', v_nome, 'titulo', r.titulo); end if;
  -- no LABBIO, ir à reunião também é ir ao laboratório
  if r.no_labbio and not exists (select 1 from presencas where registro = v_reg and registrado_em > now() - interval '4 hours') then insert into presencas (registro, registrado_em, origem) values (v_reg, now(), 'reuniao'); end if;
  return jsonb_build_object('status', 'ok', 'nome', v_nome, 'titulo', r.titulo, 'presentes', (select count(*) from reuniao_presencas where reuniao_id = r.id));
end $$;

create or replace function public.reuniao_presenca_marcar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_eu integer := public.portal_registro_atual(); r reunioes_gerais; v_reg integer := nullif(p ->> 'registro', '')::integer; f reuniao_faltas; v_tem boolean := coalesce((p ->> 'presente')::boolean, true);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into r from reunioes_gerais where id::text = p ->> 'id' and estado in ('confirmada', 'realizada');
  if not found or not exists (select 1 from membros where registro = v_reg) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if now() < public.reuniao_inicio(r) - interval '30 minutes' then return jsonb_build_object('status', 'cedo'); end if;
  if v_reg = v_eu then return jsonb_build_object('status', 'proprio'); end if;
  if v_tem then
    perform public.reuniao_marcar(r.id, v_reg, 'manual', v_eu);
    -- a presença reconhecida depois desfaz a ocorrência
    select * into f from reuniao_faltas where reuniao_id = r.id and registro = v_reg and estado in ('recusada', 'nao_enviada');
    if found then
      update reuniao_faltas set estado = 'presente' where id = f.id;
      perform public.disciplina_anular((select id from disciplina_pontos where origem = 'falta_reuniao' and origem_id = f.id::text), 'Presença na reunião reconhecida pelo Depto. de Pessoal');
    end if;
  else
    delete from reuniao_presencas where reuniao_id = r.id and registro = v_reg and como = 'manual';
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    update reuniao_faltas set estado = case when enviada_em is not null then 'enviada' when r.pedidos_em is not null then 'pedida' else 'aguarda' end where reuniao_id = r.id and registro = v_reg and estado = 'presente';
  end if;
  perform public.registrar_ato('reuniao', 'mudou', format('%s de %s, %s: %s', r.titulo, public.data_por_extenso(r.data), public.membro_nome(v_reg), case when v_tem then 'presença marcada à mão' else 'presença retirada' end), v_reg);
  return jsonb_build_object('status', 'ok');
end $$;

-- ============================================================
-- 3. A JUSTIFICATIVA
-- ============================================================
create or replace function public.reuniao_justificar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); r reunioes_gerais; f reuniao_faltas; v_t text := nullif(btrim(p ->> 'texto'), ''); v_antes boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into r from reunioes_gerais where id::text = p ->> 'id' and estado in ('confirmada', 'realizada');
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_t is null or length(v_t) < 10 then return jsonb_build_object('status', 'invalido', 'campo', 'texto', 'motivo', 'Escreva pelo menos 10 caracteres.'); end if;
  select * into f from reuniao_faltas where reuniao_id = r.id and registro = v_eu for update;
  v_antes := now() < public.reuniao_inicio(r);
  if f.id is null and not v_antes then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if f.id is null then
    if not r.conta_falta then return jsonb_build_object('status', 'dispensado'); end if;
    insert into reuniao_faltas (reuniao_id, registro, antecipada) values (r.id, v_eu, true) returning * into f; end if;
  if f.estado not in ('aguarda', 'pedida') and not (f.estado = 'enviada' and v_antes) then return jsonb_build_object('status', case when f.estado = 'enviada' then 'ja_enviado' else 'encerrado' end); end if;
  if f.estado = 'pedida' and now() > f.prazo then return jsonb_build_object('status', 'encerrado'); end if;
  update reuniao_faltas set estado = 'enviada', texto = left(v_t, 4000), enviada_em = now(), antecipada = v_antes, decidir_ate = public.horas_uteis(greatest(now(), public.reuniao_inicio(r)), 120) where id = f.id;
  if v_antes then update evento_participantes set resposta = 'nao', respondido_em = now() where evento_id = r.evento_id and registro = v_eu and coalesce(resposta, '') <> 'nao'; end if;
  perform public.notificar(array(select x from unnest(public.acomp_pessoal()) x where x <> v_eu), 'pessoal_acompanhamento', 'Justificativa para decidir: ' || public.membro_nome(v_eu), r.titulo || ' de ' || public.data_por_extenso(r.data) || '.', '#/acompanhamento/reunioes/' || r.id);
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.reuniao_falta_decidir(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_eu integer := public.portal_registro_atual(); f reuniao_faltas; r reunioes_gerais; v_ac text := p ->> 'acao'; v_t text := nullif(left(btrim(p ->> 'motivo'), 2000), ''); v_pr timestamptz := nullif(p ->> 'prazo', '')::timestamptz;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into f from reuniao_faltas where id::text = p ->> 'id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if f.registro = v_eu then return jsonb_build_object('status', 'proprio'); end if;
  select * into r from reunioes_gerais where id = f.reuniao_id;
  if v_ac = 'prazo' then
    if f.estado not in ('pedida', 'nao_enviada') then return jsonb_build_object('status', 'encerrado'); end if;
    if v_pr is null or v_pr <= now() or v_pr > now() + interval '60 days' then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
    update reuniao_faltas set estado = 'pedida', prazo = v_pr where id = f.id;
    if f.estado = 'nao_enviada' then perform public.disciplina_anular((select id from disciplina_pontos where origem = 'falta_reuniao' and origem_id = f.id::text), 'Prazo da justificativa reaberto'); delete from disciplina_pontos where origem = 'falta_reuniao' and origem_id = f.id::text; end if;
    perform public.notificar(array[f.registro], 'acomp_falta', 'Novo prazo para justificar a falta', 'Envie até ' || public.acomp_quando(v_pr) || '.', '#/acompanhamento/reunioes/' || r.id);
  elsif v_ac in ('aceitar', 'recusar') then
    if f.estado <> 'enviada' then return jsonb_build_object('status', 'encerrado'); end if;
    if v_ac = 'recusar' and v_t is null then return jsonb_build_object('status', 'invalido', 'campo', 'motivo'); end if;
    -- a falta avisada antes só vira ocorrência depois de acontecer
    if v_ac = 'recusar' and r.apurada_em is null then return jsonb_build_object('status', 'cedo'); end if;
    update reuniao_faltas set estado = case v_ac when 'aceitar' then 'aceita' else 'recusada' end, motivo = v_t, decidida_em = now(), decidida_por = v_eu where id = f.id;
    if v_ac = 'aceitar' then perform public.notificar(array[f.registro], 'acomp_falta', 'Justificativa aceita', r.titulo || ' de ' || public.data_por_extenso(r.data) || '. A falta não conta.', '#/acompanhamento/reunioes/' || r.id);
    else perform public.disciplina_pontuar('falta_reuniao', f.id::text, f.registro, public.reuniao_inicio(r), format('%s de %s. Justificativa recusada: %s', r.titulo, public.data_por_extenso(r.data), v_t), v_eu); end if;
  else return jsonb_build_object('status', 'invalido', 'campo', 'acao'); end if;
  perform public.registrar_ato('reuniao', case v_ac when 'aceitar' then 'aceitou' when 'recusar' then 'recusou' else 'prorrogou' end, format('Justificativa de %s, %s de %s', public.membro_nome(f.registro), r.titulo, public.data_por_extenso(r.data)), f.registro);
  return jsonb_build_object('status', 'ok');
end $$;

-- ============================================================
-- 4. O QUE CADA UM VÊ
-- ============================================================
create or replace function public.reuniao_json(r public.reunioes_gerais, p_reg integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'titulo', r.titulo, 'data', r.data, 'hora_inicio', to_char(r.hora_inicio, 'HH24:MI'), 'hora_fim', to_char(r.hora_fim, 'HH24:MI'), 'inicio', public.reuniao_inicio(r), 'fim', public.reuniao_fim(r), 'local', coalesce(r.local, case when r.no_labbio then 'LABBIO' end), 'no_labbio', r.no_labbio,
    'latitude', r.latitude, 'longitude', r.longitude, 'raio_m', r.raio_m, 'estado', r.estado, 'conta_falta', r.conta_falta, 'evento_id', r.evento_id, 'confirmar_ate', r.data - 14, 'aberta', public.reuniao_aberta(r),
    'resposta', (select x.resposta from evento_participantes x where x.evento_id = r.evento_id and x.registro = p_reg), 'presente', exists (select 1 from reuniao_presencas x where x.reuniao_id = r.id and x.registro = p_reg),
    'falta', (select jsonb_build_object('id', f.id, 'estado', f.estado, 'texto', f.texto, 'prazo', f.prazo, 'enviada_em', f.enviada_em, 'motivo', f.motivo, 'decidida_em', f.decidida_em, 'antecipada', f.antecipada) from reuniao_faltas f where f.reuniao_id = r.id and f.registro = p_reg)) $$;

create or replace function public.reunioes_inicio()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); v_g boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_g := public.reuniao_gere();
  return jsonb_build_object('status', 'ok', 'gere', v_g, 'pessoal', public.acomp_gere(), 'reunioes', coalesce((select jsonb_agg(public.reuniao_json(r, v_eu) || case when v_g then jsonb_build_object('presentes', (select count(*) from reuniao_presencas x where x.reuniao_id = r.id), 'convidados', (select count(*) from evento_participantes x where x.evento_id = r.evento_id),
      'para_decidir', case when public.acomp_gere() then (select count(*) from reuniao_faltas f where f.reuniao_id = r.id and f.estado = 'enviada' and f.registro <> v_eu) end) else '{}'::jsonb end order by r.data desc) from reunioes_gerais r where r.estado <> 'cancelada' or v_g), '[]'::jsonb));
end $$;

create or replace function public.reuniao_ver(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); r reunioes_gerais; v_g boolean; v_p boolean;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into r from reunioes_gerais where id::text = p_id; v_g := public.reuniao_gere(); v_p := public.acomp_gere();
  if not found or r.id is null or (r.estado = 'cancelada' and not v_g) then return jsonb_build_object('status', 'nao_encontrado'); end if;
  return jsonb_build_object('status', 'ok', 'reuniao', public.reuniao_json(r, v_eu), 'gere', v_g, 'pessoal', v_p,
    -- a justificativa é lida só pelo Pessoal: pode falar de saúde
    'pessoas', case when v_g and r.evento_id is not null then coalesce((select jsonb_agg(public.pessoa_json(x.registro) || jsonb_build_object('resposta', x.resposta, 'presente', q.registro is not null, 'como', q.como, 'em', q.em, 'marcada_por', public.membro_nome(q.marcada_por), 'ausente', public.ausencia_em(x.registro, public.reuniao_inicio(r)),
        'falta', case when f.id is not null then jsonb_build_object('id', f.id, 'estado', f.estado, 'prazo', f.prazo, 'antecipada', f.antecipada) || case when v_p and x.registro <> v_eu then jsonb_build_object('texto', f.texto, 'enviada_em', f.enviada_em, 'decidir_ate', f.decidir_ate, 'motivo', f.motivo) else '{}'::jsonb end end) order by public.membro_nome(x.registro))
        from (select registro, resposta from evento_participantes where evento_id = r.evento_id union all select p2.registro, null from reuniao_presencas p2 where p2.reuniao_id = r.id and not exists (select 1 from evento_participantes e where e.evento_id = r.evento_id and e.registro = p2.registro)) x
        left join reuniao_presencas q on q.reuniao_id = r.id and q.registro = x.registro left join reuniao_faltas f on f.reuniao_id = r.id and f.registro = x.registro), '[]'::jsonb) end);
end $$;

-- ============================================================
-- 5. A ROTINA
-- ============================================================
-- quem faltou: ativo, convidado antes da reunião, na equipe quando ela foi
-- confirmada e sem férias nem afastamento naquele horário
create or replace function public.reuniao_apurar(p_id uuid)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare r reunioes_gerais; n integer := 0;
begin
  update reunioes_gerais set estado = 'realizada', apurada_em = now() where id = p_id and estado = 'confirmada' and apurada_em is null returning * into r;
  if r.id is null then return 0; end if;
  if r.no_labbio then
    insert into reuniao_presencas (reuniao_id, registro, como, em) select r.id, x.registro, 'checkin', min(x.registrado_em) from presencas x where x.registrado_em between public.reuniao_inicio(r) - interval '30 minutes' and public.reuniao_fim(r) group by x.registro on conflict do nothing; end if;
  update reuniao_faltas f set estado = 'presente' where f.reuniao_id = r.id and f.estado in ('aguarda', 'enviada') and exists (select 1 from reuniao_presencas q where q.reuniao_id = r.id and q.registro = f.registro);
  if not r.conta_falta then return 0; end if;
  insert into reuniao_faltas (reuniao_id, registro) select r.id, m.registro from membros m join evento_participantes e on e.evento_id = r.evento_id and e.registro = m.registro
   where m.status = 'Ativo' and coalesce(m.data_ingresso, '-infinity') <= (r.confirmada_em at time zone 'America/Sao_Paulo')::date and coalesce(e.convidado_em, '-infinity') < public.reuniao_inicio(r)
     and not public.ausencia_em(m.registro, public.reuniao_inicio(r)) and not public.ausencia_em(m.registro, public.reuniao_fim(r)) and not exists (select 1 from reuniao_presencas q where q.reuniao_id = r.id and q.registro = m.registro) on conflict (reuniao_id, registro) do nothing;
  get diagnostics n = row_count; return n;
end $$;

create or replace function public.reunioes_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r reunioes_gerais; f reuniao_faltas; v_seg date; v_novos integer[]; n integer := 0; v_quem integer[]; x integer;
begin
  for r in select * from reunioes_gerais where estado in ('prevista', 'confirmada', 'realizada') and data > public.acomp_hoje() - 90 order by data for update skip locked loop
    v_quem := array(select distinct y from unnest(array_append(public.disciplina_direcao(), r.criada_por)) y where y is not null);
    if r.estado = 'prevista' then
      if r.lembrete_em is null and r.data - public.acomp_hoje() between 16 and 21 then
        update reunioes_gerais set lembrete_em = now() where id = r.id;
        perform public.notificar(v_quem, 'acomp_prazo', 'Confirmar a reunião geral de ' || public.data_por_extenso(r.data), 'Confirme até ' || public.data_por_extenso(r.data - 14) || ' para a falta contar.', '#/acompanhamento/reunioes/' || r.id); n := n + 1;
      elsif r.ultimo_em is null and r.data - public.acomp_hoje() between 14 and 15 then
        update reunioes_gerais set ultimo_em = now() where id = r.id;
        perform public.notificar(v_quem, 'acomp_prazo', 'Últimos dias para confirmar a reunião geral', 'De ' || public.data_por_extenso(r.data) || '. Depois de ' || public.data_por_extenso(r.data - 14) || ', a presença conta e a falta não.', '#/acompanhamento/reunioes/' || r.id); n := n + 1;
      end if;
      continue;
    end if;
    -- quem entrou no NRO_GERAL depois da confirmação também é convidado
    if r.estado = 'confirmada' and r.evento_id is not null and now() < public.reuniao_inicio(r) then
      v_novos := array(select m.registro from membros m where public.membro_na_equipe(m.status) and (public.grupo_por_nome('NRO_GERAL') is null or public.esta_no_grupo(public.grupo_por_nome('NRO_GERAL'), m.registro)) and not exists (select 1 from evento_participantes e where e.evento_id = r.evento_id and e.registro = m.registro));
      if v_novos <> '{}' then
        insert into evento_participantes (evento_id, registro, origem, papel, resposta, convidado_em) select r.evento_id, y, 'grupo', 'obrigatorio', 'pendente', now() from unnest(v_novos) y;
        perform public.agenda_enfileirar(r.evento_id, 'convite', v_novos, '{}');
        perform public.agenda_sino(v_novos, 'agenda_convite', 'Convite: ' || r.titulo, public.agenda_quando(r.data, null, r.hora_inicio, r.hora_fim), '#/agenda/evento/' || r.evento_id); n := n + 1;
      end if;
    end if;
    if r.estado = 'confirmada' and now() > public.reuniao_fim(r) then perform public.reuniao_apurar(r.id); select * into r from reunioes_gerais where id = r.id; n := n + 1; end if;
    if r.estado <> 'realizada' or not r.conta_falta then continue; end if;
    v_seg := public.acomp_segunda(r.data) + 7;
    if r.pedidos_em is null and now() >= public.acomp_ts(v_seg, '08:00') then
      update reunioes_gerais set pedidos_em = now() where id = r.id; n := n + 1;
      for f in update reuniao_faltas set estado = 'pedida', prazo = public.acomp_prazo_da_ausencia(greatest(public.acomp_ts(v_seg + 4, '23:59'), now() + interval '3 days'), registro) where reuniao_id = r.id and estado = 'aguarda' returning * loop
        perform public.notificar(array[f.registro], 'acomp_falta', 'Falta à reunião geral de ' || public.data_por_extenso(r.data), 'Envie a justificativa até ' || public.acomp_quando(f.prazo) || '. Sem ela, a falta vira ocorrência.', '#/acompanhamento/reunioes/' || r.id); end loop;
    end if;
    if r.pedidos_em is not null and r.ultimato_em is null and now() >= public.acomp_ts(v_seg + 4, '08:00') then
      update reunioes_gerais set ultimato_em = now() where id = r.id; n := n + 1;
      for f in select * from reuniao_faltas where reuniao_id = r.id and estado = 'pedida' and prazo > now() and prazo < now() + interval '36 hours' loop
        perform public.notificar(array[f.registro], 'acomp_falta', 'Último dia para justificar a falta', 'O prazo é ' || public.acomp_quando(f.prazo) || '. Depois dele, a falta vira ocorrência.', '#/acompanhamento/reunioes/' || r.id); end loop;
    end if;
    for f in select * from reuniao_faltas where reuniao_id = r.id and estado = 'pedida' and prazo <= now() loop
      update reuniao_faltas set estado = 'nao_enviada', decidida_em = now() where id = f.id;
      perform public.disciplina_pontuar('falta_reuniao', f.id::text, f.registro, public.reuniao_inicio(r), format('%s de %s. Justificativa não enviada até %s', r.titulo, public.data_por_extenso(r.data), public.acomp_quando(f.prazo)), null); n := n + 1; end loop;
    -- o Pessoal perdeu o prazo: quem justificou não é prejudicado
    for f in select * from reuniao_faltas where reuniao_id = r.id and estado = 'enviada' and decidir_ate <= now() loop
      update reuniao_faltas set estado = 'aceita', motivo = 'Aceita sem análise: o prazo de resposta terminou.', decidida_em = now() where id = f.id;
      perform public.notificar(array[f.registro], 'acomp_falta', 'Justificativa aceita', r.titulo || ' de ' || public.data_por_extenso(r.data) || '. A falta não conta.', '#/acompanhamento/reunioes/' || r.id); n := n + 1; end loop;
  end loop;
  return jsonb_build_object('feitos', n);
end $$;

-- A PCM do mês abre na segunda depois da reunião geral confirmada. Mês sem
-- reunião: primeira segunda do mês seguinte. O que alguém ajustou, a
-- rotina não toca; o que alguém cancelou, ela não refaz.
create or replace function public.pcm_agendar()
returns integer language plpgsql volatile security definer set search_path = public as $$
declare f acomp_ferramentas := public.acomp_ferramenta('pcm'); r reunioes_gerais; q acomp_rodadas; v_ref date; v_seg date; n integer := 0; v_nova acomp_rodadas;
begin
  if not f.ativa then return 0; end if;
  update acomp_rodadas a set estado = 'cancelada' from reunioes_gerais x where a.reuniao_id = x.id and a.ferramenta = 'pcm' and a.estado = 'agendada' and a.automatica and not a.ajustada and x.estado = 'cancelada';
  for r in select * from reunioes_gerais where estado in ('confirmada', 'realizada') and data >= public.acomp_hoje() - 2 and data <= public.acomp_hoje() + 60 order by data loop
    v_ref := date_trunc('month', r.data)::date; v_seg := public.acomp_segunda(r.data) + 7;
    select * into q from acomp_rodadas where reuniao_id = r.id and ferramenta = 'pcm' order by criada_em desc limit 1;
    if found then
      if q.estado = 'agendada' and q.automatica and not q.ajustada and (q.abre_em at time zone 'America/Sao_Paulo')::date <> v_seg then
        delete from acomp_rodadas where id = q.id; v_nova := public.acomp_rodada_criar('pcm', public.acomp_titulo('pcm', v_ref), v_ref, v_seg, true, r.id); n := n + 1; end if;
    elsif not exists (select 1 from acomp_rodadas where ferramenta = 'pcm' and referencia = v_ref and (estado <> 'cancelada' or reuniao_id is null)) then
      v_nova := public.acomp_rodada_criar('pcm', public.acomp_titulo('pcm', v_ref), v_ref, v_seg, true, r.id); n := n + 1;
    end if;
  end loop;
  v_ref := (date_trunc('month', public.acomp_hoje()) - interval '1 month')::date;
  v_seg := (select d::date from generate_series(date_trunc('month', public.acomp_hoje()), date_trunc('month', public.acomp_hoje()) + interval '6 days', interval '1 day') d where extract(isodow from d) = 1);
  if coalesce(f.cfg ->> 'sem_reuniao', 'primeira_segunda') = 'primeira_segunda' and public.acomp_hoje() <= v_seg and not exists (select 1 from acomp_rodadas where ferramenta = 'pcm' and referencia = v_ref)
     and not exists (select 1 from reunioes_gerais where estado in ('confirmada', 'realizada') and date_trunc('month', data)::date = v_ref) then
    v_nova := public.acomp_rodada_criar('pcm', public.acomp_titulo('pcm', v_ref), v_ref, v_seg, true); n := n + 1; end if;
  return n;
end $$;

do $$ declare f text; n text; begin
  for n in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'reuniao\_%' or p.proname like 'reunioes\_%' or p.proname = 'pcm_agendar') loop execute format('revoke all on function %s from public, anon, authenticated', n); end loop;
  foreach f in array array['reuniao_salvar(jsonb)', 'reuniao_acao(jsonb)', 'reuniao_qr(text)', 'reuniao_checkin(text,double precision,double precision,double precision)', 'reuniao_presenca_marcar(jsonb)', 'reuniao_justificar(jsonb)', 'reuniao_falta_decidir(jsonb)', 'reunioes_inicio()', 'reuniao_ver(text)'] loop
    execute format('grant execute on function public.%s to authenticated', f); end loop;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.0_3_reunioes_gerais',
  'SOMA 3.1.0: reuniões gerais com confirmação, QR próprio no local, justificativa de falta e decisão do Depto. de Pessoal; a PCM do mês segue a reunião')
on conflict (id) do nothing;
