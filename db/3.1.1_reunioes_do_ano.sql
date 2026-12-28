-- ============================================================
-- SOMA 3.1.1: O ANO DAS REUNIÕES GERAIS
--
--   . São dez por ano: de fevereiro, a de abertura, a dezembro, a de
--     fechamento, sem julho. A leitura passa a ser por ano, com as respostas
--     do convite e o que a reunião tem para abrir.
--   . Cada reunião ganha a apresentação (o arquivo do Canva que todos
--     editam), a pauta, as observações, a ata e a gravação. As observações
--     vão também no convite da agenda.
--   . As datas do ano se marcam de uma vez: ou entram todas, ou nenhuma.
--   . O que já estava na agenda antes da 3.1.0 aparece no ano, só para ver.
-- Pré-requisito: 3.1.0_3. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.reuniao_salvar(jsonb)') is null then raise exception using message = 'Falta aplicar a db/3.1.0_3_reunioes_gerais.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

alter table public.reunioes_gerais add column if not exists apresentacao_url text, add column if not exists pauta text, add column if not exists observacoes text, add column if not exists ata_url text, add column if not exists gravacao_url text;

create or replace function public.reuniao_json(r public.reunioes_gerais, p_reg integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', r.id, 'titulo', r.titulo, 'data', r.data, 'hora_inicio', to_char(r.hora_inicio, 'HH24:MI'), 'hora_fim', to_char(r.hora_fim, 'HH24:MI'), 'inicio', public.reuniao_inicio(r), 'fim', public.reuniao_fim(r), 'local', coalesce(r.local, case when r.no_labbio then 'LABBIO' end), 'no_labbio', r.no_labbio,
    'latitude', r.latitude, 'longitude', r.longitude, 'raio_m', r.raio_m, 'estado', r.estado, 'conta_falta', r.conta_falta, 'evento_id', r.evento_id, 'confirmar_ate', r.data - 14, 'aberta', public.reuniao_aberta(r),
    'resposta', (select x.resposta from evento_participantes x where x.evento_id = r.evento_id and x.registro = p_reg), 'presente', exists (select 1 from reuniao_presencas x where x.reuniao_id = r.id and x.registro = p_reg),
    'apresentacao_url', r.apresentacao_url, 'pauta', r.pauta, 'observacoes', r.observacoes, 'ata_url', r.ata_url, 'gravacao_url', r.gravacao_url, 'respostas', public.reuniao_respostas(r.evento_id),
    'falta', (select jsonb_build_object('id', f.id, 'estado', f.estado, 'texto', f.texto, 'prazo', f.prazo, 'enviada_em', f.enviada_em, 'motivo', f.motivo, 'decidida_em', f.decidida_em, 'antecipada', f.antecipada) from reuniao_faltas f where f.reuniao_id = r.id and f.registro = p_reg)) $$;
-- quantos vão, talvez, não vão e não responderam; sem convite, nulo
create or replace function public.reuniao_respostas(p_evento uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when count(*) > 0 then jsonb_build_object('vou', count(*) filter (where resposta = 'vou'), 'talvez', count(*) filter (where resposta = 'talvez'), 'nao', count(*) filter (where resposta = 'nao'), 'pendente', count(*) filter (where coalesce(resposta, 'pendente') = 'pendente')) end
    from evento_participantes where evento_id = p_evento $$;
-- as reuniões gerais que estavam só na agenda
create or replace function public.reunioes_da_agenda()
returns setof public.eventos language sql stable security definer set search_path = public as $$
  select distinct on (e.data) e.* from eventos e where e.data is not null and coalesce(e.status, '') <> 'Cancelado' and (e.tipo = 'Reunião geral' or e.titulo ~* '^\s*reuni[aã]o geral( de [a-zç]+)?\s*$')
     and not exists (select 1 from reunioes_gerais r where r.evento_id = e.id or (r.data = e.data and r.estado <> 'cancelada'))
   order by e.data, (select count(*) from evento_participantes p where p.evento_id = e.id) desc, e.id $$;

-- p_ano: o ano; 0, o da próxima reunião marcada ou o atual; sem ele, todas
drop function if exists public.reunioes_inicio();
create or replace function public.reunioes_inicio(p_ano integer default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); v_g boolean; v_ano integer := p_ano; v_hoje integer := extract(year from public.acomp_hoje())::integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_g := public.reuniao_gere();
  if v_ano = 0 then v_ano := coalesce((select extract(year from data)::integer from reunioes_gerais where estado in ('prevista', 'confirmada') and data >= public.acomp_hoje() order by data limit 1), v_hoje); end if;
  return jsonb_build_object('status', 'ok', 'gere', v_g, 'pessoal', public.acomp_gere(), 'reunioes', coalesce((select jsonb_agg(public.reuniao_json(r, v_eu) || case when v_g then jsonb_build_object('presentes', (select count(*) from reuniao_presencas x where x.reuniao_id = r.id), 'convidados', (select count(*) from evento_participantes x where x.evento_id = r.evento_id),
      'para_decidir', case when public.acomp_gere() then (select count(*) from reuniao_faltas f where f.reuniao_id = r.id and f.estado = 'enviada' and f.registro <> v_eu) end) else '{}'::jsonb end order by r.data desc) from reunioes_gerais r
      where case when v_ano is null then r.estado <> 'cancelada' or v_g else extract(year from r.data) = v_ano end), '[]'::jsonb))
    || case when v_ano is null then '{}'::jsonb else jsonb_build_object('ano', v_ano, 'hoje', public.acomp_hoje(),
      'anos', (select jsonb_agg(y order by y desc) from (select v_ano as y union select v_hoje union select v_hoje + 1 union select extract(year from data)::integer from reunioes_gerais union select extract(year from data)::integer from public.reunioes_da_agenda()) z),
      'da_agenda', coalesce((select jsonb_agg(jsonb_build_object('evento_id', e.id, 'titulo', coalesce(nullif(btrim(e.titulo), ''), e.tipo), 'data', e.data, 'hora_inicio', to_char(e.hora_inicio, 'HH24:MI'), 'hora_fim', to_char(e.hora_fim, 'HH24:MI'), 'local', coalesce((select s.nome from espacos s where s.id = e.espaco_id), nullif(btrim(e.local), '')),
          'respostas', public.reuniao_respostas(e.id), 'resposta', (select x.resposta from evento_participantes x where x.evento_id = e.id and x.registro = v_eu)) order by e.data desc)
        from public.reunioes_da_agenda() e where extract(year from e.data) = v_ano and public.agenda_pode_ver(e.id)), '[]'::jsonb)) end;
end $$;

-- o texto do convite: as observações vêm antes de como a presença é contada
create or replace function public.reuniao_descricao(r public.reunioes_gerais)
returns text language sql immutable set search_path = public as $$ select concat_ws(E'\n\n', nullif(btrim(r.observacoes), ''), 'A presença é pelo QR da reunião, na entrada, a partir de 30 minutos antes.') $$;
create or replace function public.reuniao_convite(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r reunioes_gerais; v_g integer := public.grupo_por_nome('NRO_GERAL'); v jsonb;
begin
  select * into r from reunioes_gerais where id = p_id;
  -- quem mexe passa a ser quem organiza: a agenda só deixa editar o dono ou a gestão
  if r.evento_id is not null then update eventos set owner_registro = public.portal_registro_atual() where id = r.evento_id; end if;
  v := jsonb_build_object('titulo', r.titulo, 'data', r.data, 'hora_inicio', r.hora_inicio, 'hora_fim', r.hora_fim, 'local', coalesce(r.local, case when r.no_labbio then 'LABBIO' end), 'visibilidade', 'equipe', 'lembretes', '[1440]'::jsonb,
    'descricao', public.reuniao_descricao(r)) || case when r.evento_id is not null then jsonb_build_object('id', r.evento_id) when v_g is null then '{"todos":true}'::jsonb else jsonb_build_object('grupos', jsonb_build_array(v_g)) end;
  v := public.agenda_evento_salvar(v);
  if v ->> 'status' = 'ok' and r.evento_id is null then update reunioes_gerais set evento_id = (v ->> 'id')::uuid where id = r.id; end if;
  return v;
end $$;

-- p: {id, apresentacao_url, pauta, observacoes, ata_url, gravacao_url}. Só muda o que veio
create or replace function public.reuniao_material(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); r reunioes_gerais; k text; v text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.reuniao_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
  select * into r from reunioes_gerais where id::text = p ->> 'id' and estado <> 'cancelada' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  foreach k in array array['apresentacao_url', 'ata_url', 'gravacao_url'] loop
    v := nullif(btrim(p ->> k), '');
    if v is not null and (length(v) > 1000 or v !~* '^https://[a-z0-9.-]+\.[a-z]{2,}(/\S*)?$') then return jsonb_build_object('status', 'invalido', 'campo', k, 'motivo', 'Cole o endereço completo, com https://.'); end if;
    -- a apresentação é montada por todos: o link do Canva precisa ser o de edição
    if k = 'apresentacao_url' and v is distinct from r.apresentacao_url and v ~* '^https://(www\.)?canva\.com/design/[^?#]*/(view|watch|present)' and now() < public.reuniao_fim(r) then return jsonb_build_object('status', 'invalido', 'campo', k, 'motivo', 'Este link do Canva só permite ver. Copie o de edição.'); end if;
    if p ? k then r := jsonb_populate_record(r, jsonb_build_object(k, v)); end if;
  end loop;
  if p ? 'pauta' then r.pauta := nullif(left(btrim(p ->> 'pauta'), 4000), ''); end if;
  if p ? 'observacoes' then r.observacoes := nullif(left(btrim(p ->> 'observacoes'), 2000), ''); end if;
  update reunioes_gerais set apresentacao_url = r.apresentacao_url, pauta = r.pauta, observacoes = r.observacoes, ata_url = r.ata_url, gravacao_url = r.gravacao_url where id = r.id;
  -- só o texto do convite: ninguém é avisado de novo
  if p ? 'observacoes' and r.evento_id is not null then update eventos set pauta = public.reuniao_descricao(r) where id = r.evento_id and pauta is distinct from public.reuniao_descricao(r); end if;
  perform public.registrar_ato('reuniao', 'mudou', r.titulo || ' de ' || public.data_por_extenso(r.data) || ': detalhes');
  return jsonb_build_object('status', 'ok');
end $$;

-- p: {itens:[{data, titulo}], hora_inicio, hora_fim, no_labbio, local}. Uma data recusada desfaz as outras
create or replace function public.reunioes_marcar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); i jsonb; v jsonb; n integer := 0;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.reuniao_gere() then return jsonb_build_object('status', 'sem_permissao'); end if;
  if jsonb_typeof(p -> 'itens') is distinct from 'array' or jsonb_array_length(p -> 'itens') not between 1 and 12 then return jsonb_build_object('status', 'invalido', 'campo', 'itens', 'motivo', 'Preencha pelo menos uma data.'); end if;
  begin
    for i in select * from jsonb_array_elements(p -> 'itens') loop
      v := public.reuniao_salvar((p - 'itens' - 'id') || jsonb_build_object('data', i ->> 'data', 'titulo', i ->> 'titulo'));
      if v ->> 'status' <> 'ok' then raise exception using errcode = 'P0R01'; end if;
      n := n + 1;
    end loop;
  exception when sqlstate 'P0R01' then return v || jsonb_build_object('data', i ->> 'data'); end;
  return jsonb_build_object('status', 'ok', 'criadas', n);
end $$;

do $$ declare n text; begin
  foreach n in array array['reuniao_json(public.reunioes_gerais,integer)', 'reuniao_respostas(uuid)', 'reunioes_da_agenda()', 'reunioes_inicio(integer)', 'reuniao_material(jsonb)', 'reuniao_descricao(public.reunioes_gerais)', 'reuniao_convite(uuid)', 'reunioes_marcar(jsonb)'] loop execute format('revoke all on function public.%s from public, anon, authenticated', n); end loop;
  grant execute on function public.reunioes_inicio(integer), public.reuniao_material(jsonb), public.reunioes_marcar(jsonb) to authenticated;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.1_reunioes_do_ano',
  'SOMA 3.1.1: o ano das reuniões gerais, com respostas do convite, apresentação, pauta, observações, ata e gravação, e as datas do ano marcadas de uma vez')
on conflict (id) do nothing;
