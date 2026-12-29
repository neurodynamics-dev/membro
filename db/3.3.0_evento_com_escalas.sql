-- ============================================================
-- SOMA 3.3.0, MIGRAÇÃO, NeuroDynamics
-- EVENTO COM ESCALAS
--
--   Para o evento em que a equipe fica num estande, em salas ou em grupos, por
--   um ou mais dias. O evento continua sendo um evento da agenda; a escala é o
--   que se acrescenta a ele.
--
--   1. O EVENTO PREDEFINIDO GANHA A OPÇÃO "COM ESCALA"
--      (agenda_predefinidos.escala), e nasce o "Evento com escalas".
--   2. DIAS E HORÁRIOS (escala_janelas): cada dia com o seu início e término, e
--      mais de um período no mesmo dia se for preciso. eventos.data, data_fim,
--      hora_inicio e hora_fim guardam o primeiro início e o último término,
--      para tudo o que já lê a agenda.
--   3. COLUNAS (escala_postos): estande, sala, grupo. Cada uma diz quantas
--      pessoas precisa ao mesmo tempo e, se for o caso, de que grupo. Um
--      horário pode precisar de outro número (escala_ajustes).
--   4. QUEM ESTÁ (escala_presencas): por dia e em minutos, não por número de
--      linha. Mudar a duração dos horários ou os dias não apaga ninguém: o que
--      cai fora dos horários do evento fica guardado e não conta.
--   5. QUALQUER PESSOA QUE VÊ O EVENTO confirma a própria presença ou a de um
--      colega. Retira: a própria pessoa, quem confirmou por ela, quem organiza
--      e a gestão.
--   6. O E-MAIL DE CONFIRMAÇÃO junta as mudanças de alguns minutos num só, com
--      todos os horários da pessoa. Não há outro aviso automático.
--
-- Funções de antes que mudam, por remendo (o resto do corpo fica como está):
-- agenda_evento (diz se tem escala), agenda_evento_salvar (não perde quem está
-- na escala nem muda a data por fora dela), agenda_envios_lote (gera o e-mail
-- da escala) e portal_agenda_ocupacao (ocupa só os horários da pessoa).
--
-- Pré-requisito: 2.31.1 (a agenda com os grupos). Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.agenda_evento_salvar(jsonb)') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'eventos' and column_name = 'grupo_ids') then
    raise exception using message = 'Falta aplicar a 2.31.1 (db/2.31.1_agenda_grupos.sql) antes desta migração.';
  end if;
end $$;

-- ------------------------------------------------------------
-- 1. O EVENTO PREDEFINIDO
-- ------------------------------------------------------------
alter table public.agenda_predefinidos add column if not exists escala boolean not null default false;
comment on column public.agenda_predefinidos.escala is
  'O evento criado com este predefinido tem escala: dias e horários em matriz, e a equipe confirma presença por horário (3.3.0).';

insert into public.agenda_predefinidos (nome, cor, visibilidade, ordem, lembretes, duracao_min, escala)
values ('Evento com escalas', '#7FA7F2', 'equipe', 35, '{1440}', 480, true)
on conflict (nome) do nothing;

-- ------------------------------------------------------------
-- 2. TABELAS (só as funções leem e escrevem)
-- ------------------------------------------------------------
create table if not exists public.escalas (
  evento_id     uuid primary key references public.eventos(id) on delete cascade,
  passo_min     integer not null default 60 check (passo_min between 10 and 480),   -- a duração de cada horário
  atualizado_em timestamptz not null default now()
);
create table if not exists public.escala_janelas (
  evento_id uuid not null references public.escalas(evento_id) on delete cascade,
  data      date not null,
  de        integer not null check (de between 0 and 1439),                          -- minutos desde 0h
  ate       integer not null check (ate between 1 and 1440),
  primary key (evento_id, data, de), check (ate > de)
);
create table if not exists public.escala_postos (
  id        uuid primary key default gen_random_uuid(),
  evento_id uuid not null references public.escalas(evento_id) on delete cascade,
  nome      text not null check (length(trim(nome)) between 1 and 60),
  ordem     integer not null default 0,
  minimo    integer not null default 1 check (minimo between 0 and 99),              -- pessoas ao mesmo tempo
  regras    jsonb not null default '[]'::jsonb,                                      -- [{"grupo": id, "minimo": n}]
  ativo     boolean not null default true                                           -- retirado da escala, com quem já tinha confirmado
);
create index if not exists idx_escala_postos_evento on public.escala_postos (evento_id, ordem);
create table if not exists public.escala_ajustes (
  posto_id uuid not null references public.escala_postos(id) on delete cascade,
  data     date not null,
  minimo   integer not null check (minimo between 0 and 99),                         -- 0 = não precisa de ninguém
  faixas   int4multirange not null,
  primary key (posto_id, data, minimo)
);
create table if not exists public.escala_presencas (
  posto_id  uuid not null references public.escala_postos(id) on delete cascade,
  registro  integer not null references public.membros(registro) on delete cascade,
  data      date not null,
  faixas    int4multirange not null,
  por       integer references public.membros(registro) on delete set null,          -- quem confirmou por último
  atualizado_em timestamptz not null default now(),
  primary key (posto_id, registro, data)
);
create index if not exists idx_escala_presencas_pessoa on public.escala_presencas (registro, data);
create table if not exists public.escala_avisos (                                    -- quem ainda vai receber o e-mail
  evento_id uuid not null references public.eventos(id) on delete cascade,
  registro  integer not null references public.membros(registro) on delete cascade,
  por       integer references public.membros(registro) on delete set null,          -- o colega, quando não foi a própria pessoa
  desde     timestamptz not null default now(),
  mudou_em  timestamptz not null default now(),
  primary key (evento_id, registro)
);
do $$ declare t text; begin
  foreach t in array array['escalas','escala_janelas','escala_postos','escala_ajustes','escala_presencas','escala_avisos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

alter table public.agenda_envios drop constraint if exists agenda_envios_tipo_check;
alter table public.agenda_envios add constraint agenda_envios_tipo_check
  check (tipo in ('convite','alteracao','cancelamento','lembrete','escala'));

-- ------------------------------------------------------------
-- 3. AJUDANTES
-- ------------------------------------------------------------
create or replace function public.escala_hm(p integer) returns text
language sql immutable set search_path = public as $$ select lpad((p / 60)::text, 2, '0') || ':' || lpad((p % 60)::text, 2, '0') $$;

-- "09:30" em minutos; nulo quando não é hora
create or replace function public.escala_min(p text) returns integer
language sql immutable set search_path = public as $$
  select case when p ~ '^([01]\d|2[0-3]):[0-5]\d(:\d\d)?$' or p = '24:00' then split_part(p, ':', 1)::integer * 60 + split_part(p, ':', 2)::integer end $$;

-- os períodos do evento num dia
create or replace function public.escala_dia(p_evento uuid, p_data date) returns int4multirange
language sql stable security definer set search_path = public as $$
  select coalesce(range_agg(int4range(de, ate)), '{}'::int4multirange) from escala_janelas where evento_id = p_evento and data = p_data $$;

-- quem está na escala, só o que vale hoje: coluna ativa, dentro dos horários, gente da equipe
create or replace function public.escala_vale(p_evento uuid)
returns table (posto_id uuid, posto text, ordem integer, registro integer, data date, faixas int4multirange, por integer)
language sql stable security definer set search_path = public as $$
  select x.* from (
    select o.id, o.nome, o.ordem, pr.registro, pr.data, pr.faixas * public.escala_dia(p_evento, pr.data) as f, pr.por
      from escala_postos o
      join escala_presencas pr on pr.posto_id = o.id
      join membros m on m.registro = pr.registro and coalesce(m.status,'') not in ('Desligado','Egresso')
     where o.evento_id = p_evento and o.ativo) x
   where not isempty(x.f) $$;

-- os trechos escolhidos na tela, conferidos: coluna deste evento e hora dentro do dia
create or replace function public.escala_faixas(p_evento uuid, p jsonb)
returns table (posto_id uuid, data date, faixas int4multirange)
language sql stable security definer set search_path = public as $$
  select o.id, (x->>'data')::date, range_agg(int4range((x->>'de')::integer, (x->>'ate')::integer))
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) x
    join escala_postos o on o.id::text = x->>'posto' and o.evento_id = p_evento and o.ativo
   where x->>'data' ~ '^\d{4}-\d\d-\d\d$' and x->>'de' ~ '^\d{1,4}$' and x->>'ate' ~ '^\d{1,4}$'
     and (x->>'de')::integer < (x->>'ate')::integer and (x->>'ate')::integer <= 1440
   group by 1, 2 $$;

create or replace function public.escala_avisar(p_evento uuid, p_regs integer[], p_por integer) returns void
language sql volatile security definer set search_path = public as $$
  insert into escala_avisos (evento_id, registro, por)
  select p_evento, r, nullif(p_por, r) from unnest(p_regs) r
  on conflict (evento_id, registro) do update set por = excluded.por, mudou_em = now() $$;

-- ------------------------------------------------------------
-- 4. LER
-- ------------------------------------------------------------
create or replace function public.escala_ler(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e public.eventos%rowtype; k public.escalas%rowtype; v_eu integer := public.portal_registro_atual(); v_ed boolean;
begin
  select * into e from eventos where id = p_id;
  if not found or not public.agenda_pode_ver(p_id) then return jsonb_build_object('status','nao_encontrado'); end if;
  select * into k from escalas where evento_id = p_id;
  if not found then return jsonb_build_object('status','sem_escala'); end if;
  v_ed := public.agenda_gestor() or (v_eu is not null and e.owner_registro = v_eu);
  return jsonb_build_object(
    'status', 'ok', 'id', e.id, 'passo', k.passo_min, 'pode_editar', v_ed, 'eu', v_eu,
    'pode_confirmar', coalesce(e.status,'') <> 'Cancelado'
      and exists (select 1 from membros where registro = v_eu and coalesce(status,'') not in ('Desligado','Egresso')),
    'janelas', coalesce((select jsonb_agg(jsonb_build_object('data', data, 'de', de, 'ate', ate) order by data, de)
      from escala_janelas where evento_id = p_id), '[]'::jsonb),
    'postos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'minimo', minimo, 'regras', regras) order by ordem, nome)
      from escala_postos where evento_id = p_id and ativo), '[]'::jsonb),
    -- os grupos das regras, com quem está neles (e abaixo deles)
    'grupos', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'nome', g.nome,
        'pessoas', coalesce((select jsonb_agg(m.registro order by m.registro) from membros m
           where coalesce(m.status,'') not in ('Desligado','Egresso') and public.esta_no_grupo(g.id, m.registro)), '[]'::jsonb)) order by g.nome)
      from grupos g where g.id in (select (r->>'grupo')::integer from escala_postos o, jsonb_array_elements(o.regras) r
        where o.evento_id = p_id and o.ativo)), '[]'::jsonb),
    'ajustes', coalesce((select jsonb_agg(jsonb_build_object('posto', a.posto_id, 'data', a.data, 'de', lower(f), 'ate', upper(f), 'minimo', a.minimo))
      from escala_ajustes a join escala_postos o on o.id = a.posto_id and o.ativo and o.evento_id = p_id, unnest(a.faixas) f), '[]'::jsonb),
    'presencas', coalesce((select jsonb_agg(jsonb_build_object('posto', v.posto_id, 'registro', v.registro, 'nome', m.nome,
        'data', v.data, 'de', lower(f), 'ate', upper(f), 'por', v.por) order by m.nome, v.data, lower(f))
      from public.escala_vale(p_id) v join membros m on m.registro = v.registro, unnest(v.faixas) f), '[]'::jsonb));
end $$;

-- ------------------------------------------------------------
-- 5. SALVAR O EVENTO COM A ESCALA, de uma vez
--    p = { evento: <o que agenda_evento_salvar recebe>, escala: { passo,
--          janelas: [{data, inicio, fim}], postos: [{id?, nome, minimo, regras}] } }
-- ------------------------------------------------------------
create or replace function public.escala_evento_salvar(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  s jsonb := coalesce(p->'escala', '{}'::jsonb);
  v_id uuid := nullif(p->'evento'->>'id','')::uuid;
  v_passo integer := coalesce(nullif(s->>'passo','')::integer, 60);
  v_n integer; v_di date; v_df date; v_hi integer; v_hf integer;
  v_r jsonb; x jsonb; v_posto uuid; v_ficam uuid[] := '{}'; v_i integer := 0; v_fora integer; v_regras jsonb;
begin
  if v_passo not between 10 and 480 then return jsonb_build_object('status','invalido','campo','passo'); end if;
  if v_id is not null and exists (select 1 from eventos where id = v_id and serie_id is not null) then
    return jsonb_build_object('status','escala_serie'); end if;

  -- dias e horários; terminar à meia-noite é 24:00
  create temp table if not exists _ej (data date, de integer, ate integer) on commit drop;
  truncate _ej;
  begin
    insert into _ej select (j->>'data')::date, public.escala_min(j->>'inicio'), coalesce(nullif(public.escala_min(j->>'fim'), 0), 1440)
      from jsonb_array_elements(case when jsonb_typeof(s->'janelas') = 'array' then s->'janelas' else '[]' end) j;
  exception when others then return jsonb_build_object('status','invalido','campo','dias'); end;
  select count(*) into v_n from _ej;
  if v_n = 0 or v_n > 90 or exists (select 1 from _ej where data is null or de is null or ate <= de)
     or exists (select 1 from jsonb_array_elements(s->'janelas') j where public.escala_min(j->>'fim') is null) then
    return jsonb_build_object('status','invalido','campo','dias'); end if;
  if exists (select 1 from _ej a join _ej b on a.data = b.data and a.ctid < b.ctid and a.de < b.ate and b.de < a.ate) then
    return jsonb_build_object('status','invalido','campo','dias_repetidos'); end if;
  if (select sum(ceil((ate - de)::numeric / v_passo)) from _ej) > 1000 then return jsonb_build_object('status','invalido','campo','passo'); end if;

  -- colunas
  if jsonb_typeof(s->'postos') is distinct from 'array' or jsonb_array_length(s->'postos') not between 1 and 30
     or exists (select 1 from jsonb_array_elements(s->'postos') o where length(trim(coalesce(o->>'nome',''))) not between 1 and 60
                 or coalesce(o->>'minimo','1') !~ '^\d{1,2}$') then
    return jsonb_build_object('status','invalido','campo','colunas'); end if;

  -- o primeiro início e o último término, para o resto da agenda
  select data, de into v_di, v_hi from _ej order by data, de limit 1;
  select data, ate into v_df, v_hf from _ej order by data desc, ate desc limit 1;
  perform set_config('soma.escala', 'sim', true);
  v_r := public.agenda_evento_salvar(coalesce(p->'evento','{}'::jsonb) || jsonb_build_object(
    'data', v_di, 'data_fim', case when v_df > v_di then v_df end, 'hora_inicio', public.escala_hm(v_hi),
    'hora_fim', case when v_hf = 1440 then '23:59' else public.escala_hm(v_hf) end,
    'dia_inteiro', false, 'recorrencia', 'Única', 'repetir_ate', null, 'aplicar', 'este'));
  perform set_config('soma.escala', '', true);
  if v_r->>'status' <> 'ok' then return v_r; end if;
  v_id := (v_r->>'id')::uuid;

  insert into escalas (evento_id, passo_min) values (v_id, v_passo)
  on conflict (evento_id) do update set passo_min = excluded.passo_min, atualizado_em = now();
  delete from escala_janelas where evento_id = v_id;
  insert into escala_janelas select v_id, data, de, ate from _ej;

  for x in select * from jsonb_array_elements(s->'postos') loop
    v_i := v_i + 1;
    select coalesce(jsonb_agg(jsonb_build_object('grupo', g.id, 'minimo', q.n) order by g.nome), '[]'::jsonb) into v_regras
      from (select (r->>'grupo')::integer as gid, max(greatest((r->>'minimo')::integer, 1)) as n
              from jsonb_array_elements(case when jsonb_typeof(x->'regras') = 'array' then x->'regras' else '[]' end) r
             where r->>'grupo' ~ '^\d{1,9}$' and r->>'minimo' ~ '^\d{1,2}$' group by 1) q
      join grupos g on g.id = q.gid;
    update escala_postos set nome = trim(x->>'nome'), ordem = v_i, minimo = coalesce(x->>'minimo','1')::integer, regras = v_regras, ativo = true
     where id::text = x->>'id' and evento_id = v_id returning id into v_posto;
    if not found then
      insert into escala_postos (evento_id, nome, ordem, minimo, regras)
      values (v_id, trim(x->>'nome'), v_i, coalesce(x->>'minimo','1')::integer, v_regras) returning id into v_posto; end if;
    v_ficam := v_ficam || v_posto;
  end loop;
  -- a coluna retirada só some de vez se ninguém tinha confirmado nela
  update escala_postos set ativo = false where evento_id = v_id and not (id = any(v_ficam));
  delete from escala_postos o where o.evento_id = v_id and not o.ativo and not exists (select 1 from escala_presencas where posto_id = o.id);

  -- quantas confirmações de hoje em diante ficaram fora dos horários ou das colunas
  select count(*) into v_fora from escala_presencas pr join escala_postos o on o.id = pr.posto_id
   where o.evento_id = v_id and pr.data >= current_date and (not o.ativo or not (pr.faixas <@ public.escala_dia(v_id, pr.data)));
  return v_r || jsonb_build_object('fora', v_fora);
end $$;

-- ------------------------------------------------------------
-- 6. CONFIRMAR E RETIRAR PRESENÇA
--    p = { evento, registros: [..] (vazio = a própria pessoa),
--          faixas: [{posto, data, de, ate}] } — de e ate em minutos
-- ------------------------------------------------------------
create or replace function public.escala_mudar(p jsonb, p_entra boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v_eu integer := public.portal_registro_atual();
  v_id uuid; e public.eventos%rowtype; v_regs integer[]; v_ed boolean; v_muda integer[] := '{}'; v_n integer; v_nega integer := 0;
begin
  if v_eu is null or not exists (select 1 from membros where registro = v_eu and coalesce(status,'') not in ('Desligado','Egresso')) then
    return jsonb_build_object('status','sem_vinculo'); end if;
  begin v_id := (p->>'evento')::uuid; exception when others then v_id := null; end;
  select * into e from eventos where id = v_id;
  if not found or not public.agenda_pode_ver(v_id) or not exists (select 1 from escalas where evento_id = v_id) then
    return jsonb_build_object('status','nao_encontrado'); end if;
  if coalesce(e.status,'') = 'Cancelado' then return jsonb_build_object('status','evento_cancelado'); end if;
  v_ed := public.agenda_gestor() or e.owner_registro = v_eu;

  select array_agg(m.registro) into v_regs from membros m
   where coalesce(m.status,'') not in ('Desligado','Egresso')
     and m.registro in (select t.v::integer from jsonb_array_elements_text(
       case when jsonb_typeof(p->'registros') = 'array' and jsonb_array_length(p->'registros') > 0 then p->'registros' else jsonb_build_array(v_eu) end) t(v)
       where t.v ~ '^\d{1,9}$');
  if v_regs is null or cardinality(v_regs) > 100 then return jsonb_build_object('status','invalido','campo','pessoas'); end if;
  if not exists (select 1 from public.escala_faixas(v_id, p->'faixas')) then return jsonb_build_object('status','invalido','campo','horarios'); end if;

  if p_entra then
    with novas as (
      select f.posto_id, r.reg, f.data, f.faixas * public.escala_dia(v_id, f.data) as faixas
        from public.escala_faixas(v_id, p->'faixas') f cross join unnest(v_regs) r(reg)),
    postas as (
      insert into escala_presencas as pr (posto_id, registro, data, faixas, por)
      select posto_id, reg, data, faixas, v_eu from novas where not isempty(faixas)
      on conflict (posto_id, registro, data) do update
        set faixas = pr.faixas + excluded.faixas, por = excluded.por, atualizado_em = now()
        where not (excluded.faixas <@ pr.faixas)
      returning pr.registro)
    select coalesce(array_agg(distinct registro), '{}') into v_muda from postas;
    -- quem está na escala vai ao evento
    insert into evento_participantes (evento_id, registro, origem, papel, resposta, respondido_em, convidado_em)
    select v_id, r, 'escala', 'obrigatorio', 'vou', now(), now() from unnest(v_muda) r
    on conflict (evento_id, registro) do update set resposta = 'vou', respondido_em = now()
      where evento_participantes.resposta is distinct from 'vou';
  else
    select count(distinct pr.registro) into v_nega from escala_presencas pr join public.escala_faixas(v_id, p->'faixas') f using (posto_id, data)
     where pr.registro = any(v_regs) and pr.faixas && f.faixas and not (v_ed or pr.registro = v_eu or pr.por is not distinct from v_eu);
    with tiradas as (
      update escala_presencas pr set faixas = pr.faixas - f.faixas, atualizado_em = now()
        from public.escala_faixas(v_id, p->'faixas') f
       where f.posto_id = pr.posto_id and f.data = pr.data and pr.registro = any(v_regs) and pr.faixas && f.faixas
         and (v_ed or pr.registro = v_eu or pr.por is not distinct from v_eu)
      returning pr.registro)
    select coalesce(array_agg(distinct registro), '{}') into v_muda from tiradas;
    delete from escala_presencas pr using escala_postos o where o.id = pr.posto_id and o.evento_id = v_id and isempty(pr.faixas);
    if cardinality(v_muda) = 0 and v_nega > 0 then return jsonb_build_object('status','sem_permissao'); end if;
    -- sem nenhum horário, a resposta volta a ficar em aberto
    update evento_participantes ep set resposta = 'pendente', respondido_em = null
     where ep.evento_id = v_id and ep.registro = any(v_muda) and ep.resposta = 'vou' and ep.registro is distinct from e.owner_registro
       and not exists (select 1 from public.escala_vale(v_id) v where v.registro = ep.registro);
  end if;

  if coalesce(e.data_fim, e.data) >= current_date then perform public.escala_avisar(v_id, v_muda, v_eu); end if;
  v_n := cardinality(v_muda);
  return jsonb_build_object('status','ok','pessoas', v_n, 'negadas', v_nega);
end $$;

create or replace function public.escala_confirmar(p jsonb) returns jsonb
language sql volatile security definer set search_path = public as $$ select public.escala_mudar(p, true) $$;
create or replace function public.escala_retirar(p jsonb) returns jsonb
language sql volatile security definer set search_path = public as $$ select public.escala_mudar(p, false) $$;

-- quantas pessoas estes horários precisam; minimo nulo volta ao da coluna
create or replace function public.escala_necessidade(p jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare v_eu integer := public.portal_registro_atual(); v_id uuid; v_min integer;
begin
  begin v_id := (p->>'evento')::uuid; v_min := nullif(p->>'minimo','')::integer;
  exception when others then return jsonb_build_object('status','invalido','campo','minimo'); end;
  if not exists (select 1 from eventos e join escalas k on k.evento_id = e.id where e.id = v_id and (public.agenda_gestor() or e.owner_registro = v_eu)) then
    return jsonb_build_object('status', case when public.agenda_pode_ver(v_id) then 'sem_permissao' else 'nao_encontrado' end); end if;
  if v_min not between 0 and 99 then return jsonb_build_object('status','invalido','campo','minimo'); end if;
  if not exists (select 1 from public.escala_faixas(v_id, p->'faixas')) then return jsonb_build_object('status','invalido','campo','horarios'); end if;
  update escala_ajustes a set faixas = a.faixas - f.faixas from public.escala_faixas(v_id, p->'faixas') f where f.posto_id = a.posto_id and f.data = a.data;
  if v_min is not null then
    insert into escala_ajustes as a (posto_id, data, minimo, faixas)
    select posto_id, data, v_min, faixas from public.escala_faixas(v_id, p->'faixas')
    on conflict (posto_id, data, minimo) do update set faixas = a.faixas + excluded.faixas;
  end if;
  delete from escala_ajustes a using escala_postos o where o.id = a.posto_id and o.evento_id = v_id and isempty(a.faixas);
  return jsonb_build_object('status','ok');
end $$;

-- quem responde que não vai sai dos horários que ainda vêm
create or replace function public.escala_nao_vai() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date; v_min integer := extract(epoch from (now() at time zone 'America/Sao_Paulo')::time)::integer / 60;
begin
  update escala_presencas pr set faixas = case when pr.data > v_dia then '{}'::int4multirange else pr.faixas - int4multirange(int4range(v_min, 1440)) end, atualizado_em = now()
    from escala_postos o where o.id = pr.posto_id and o.evento_id = new.evento_id and pr.registro = new.registro and pr.data >= v_dia;
  delete from escala_presencas pr using escala_postos o where o.id = pr.posto_id and o.evento_id = new.evento_id and pr.registro = new.registro and isempty(pr.faixas);
  delete from escala_avisos where evento_id = new.evento_id and registro = new.registro;
  return null;
end $$;
drop trigger if exists escala_nao_vai on public.evento_participantes;
create trigger escala_nao_vai after update of resposta on public.evento_participantes
  for each row when (new.resposta = 'nao' and old.resposta is distinct from 'nao') execute function public.escala_nao_vai();

-- ------------------------------------------------------------
-- 7. O E-MAIL: os horários da pessoa, uma vez, depois que ela para de mexer
-- ------------------------------------------------------------
create or replace function public.escala_dados(p_evento uuid, p_reg integer) returns jsonb
language sql stable security definer set search_path = public as $$
  with v as (select x.*, f from public.escala_vale(p_evento) x, unnest(x.faixas) f
              where x.registro = p_reg and x.data >= (now() at time zone 'America/Sao_Paulo')::date),
  p as (select data, ordem, posto, jsonb_agg(public.escala_hm(lower(f)) || ' às ' || public.escala_hm(upper(f)) order by lower(f)) as horas from v group by 1, 2, 3),
  d as (select data, jsonb_agg(jsonb_build_object('nome', posto, 'horarios', horas) order by ordem, posto) as postos from p group by 1)
  select jsonb_build_object(
    'dias', coalesce((select jsonb_agg(jsonb_build_object('data', data, 'quando', split_part(public.agenda_quando(data, null, null, null), ' de 2', 1), 'postos', postos) order by data) from d), '[]'::jsonb),
    'minutos', coalesce((select sum(upper(f) - lower(f)) from v), 0)) $$;

create or replace function public.escala_avisos_gerar() returns integer
language plpgsql volatile security definer set search_path = public as $$
declare a record; v jsonb; v_n integer := 0; v_tem boolean;
begin
  for a in
    delete from escala_avisos x where x.mudou_em < now() - interval '2 minutes' or x.desde < now() - interval '10 minutes' returning x.*
  loop
    v := public.escala_dados(a.evento_id, a.registro);
    v_tem := jsonb_array_length(v->'dias') > 0;
    insert into agenda_envios (evento_id, tipo, para_registro, para_email, para_nome, assunto, dados)
    select e.id, 'escala', m.registro, coalesce(nullif(m.email_nro,''), nullif(m.email_pessoal,'')), m.nome,
           case when v_tem then 'Seus horários em ' else 'Você ficou sem horários em ' end || e.titulo,
           public.agenda_dados(e.id) || v || jsonb_build_object('por', (select nome from membros where registro = a.por))
      from eventos e join membros m on m.registro = a.registro
      left join agenda_preferencias ap on ap.registro = m.registro
     where e.id = a.evento_id and coalesce(e.status,'') <> 'Cancelado' and coalesce(e.data_fim, e.data) >= current_date
       and m.status in ('Ativo','Em pausa / avaliação') and coalesce(ap.emails, true)
       and coalesce(nullif(m.email_nro,''), nullif(m.email_pessoal,'')) is not null
       -- confirmou e desistiu antes do primeiro e-mail: não há o que contar
       and (v_tem or exists (select 1 from agenda_envios z where z.evento_id = e.id and z.tipo = 'escala' and z.para_registro = m.registro));
    if found then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;

-- ------------------------------------------------------------
-- 8. OS REMENDOS NAS FUNÇÕES DA AGENDA
-- ------------------------------------------------------------
do $$
declare
  r record; v_def text; v_novo text;
begin
  for r in select * from (values
    ('public.agenda_evento(uuid)', $a$    'pode_editar', v_ed,$a$,
     $b$    'pode_editar', v_ed, 'escala', exists (select 1 from escalas k where k.evento_id = e.id),$b$),
    ('public.agenda_evento_salvar(jsonb)', $a$  ------------------------------------------------------------ criar$a$,
     $b$  -- (3.3.0) com escala, dia e hora mudam só por escala_evento_salvar, e quem está nela continua convidado
  if not v_novo and exists (select 1 from escalas where evento_id = v_id) then
    if coalesce(current_setting('soma.escala', true), '') <> 'sim'
       and (v_data is distinct from v_ev.data or v_fim is distinct from v_ev.data_fim or v_hi is distinct from v_ev.hora_inicio
            or v_hf is distinct from v_ev.hora_fim or v_rec <> 'Única') then
      return jsonb_build_object('status','tem_escala');
    end if;
    if v_todos is not null then
      v_todos := array(select unnest(v_todos) union select x.registro from public.escala_vale(v_id) x);
    end if;
  end if;

  ------------------------------------------------------------ criar$b$),
    ('public.agenda_envios_lote(integer)', E'\nbegin\n',
     E'\nbegin\n  perform public.escala_avisos_gerar();   -- (3.3.0) os horários de quem mudou a escala\n'),
    ('public.portal_agenda_ocupacao(integer[],timestamp with time zone,timestamp with time zone)',
     $a$     and coalesce(ep.resposta, 'pendente') <> 'nao'$a$,
     $b$     and coalesce(ep.resposta, 'pendente') <> 'nao'
     and not exists (select 1 from escalas k where k.evento_id = e.id)$b$),
    ('public.portal_agenda_ocupacao(integer[],timestamp with time zone,timestamp with time zone)',
     $a$  -- 3) Ausências e intervalos de presença.$a$,
     $b$  -- 2b) (3.3.0) No evento com escala, só os horários da pessoa
  select v.registro, (v.data + make_interval(mins => lower(f))) at time zone 'America/Sao_Paulo',
         (v.data + make_interval(mins => upper(f))) at time zone 'America/Sao_Paulo', false, e.titulo, 'soma'::text
    from eventos e join escalas k on k.evento_id = e.id
    cross join lateral public.escala_vale(e.id) v cross join lateral unnest(v.faixas) f
   where v.registro = any(p_registros) and coalesce(e.status,'Preparação') <> 'Cancelado'
     and (v.data + make_interval(mins => upper(f))) at time zone 'America/Sao_Paulo' > p_de
     and (v.data + make_interval(mins => lower(f))) at time zone 'America/Sao_Paulo' < p_ate

  union all

  -- 3) Ausências e intervalos de presença.$b$)) t(funcao, antes, depois)
  loop
    if to_regprocedure(r.funcao) is null then raise exception using message = 'Não achei a função ' || r.funcao || '.'; end if;
    v_def := replace(pg_get_functiondef(to_regprocedure(r.funcao)), chr(13), '');   -- as coladas do Windows têm \r
    continue when position(r.depois in v_def) > 0;                                  -- já remendada
    if position(r.antes in v_def) = 0 then
      raise exception using message = 'A função ' || r.funcao || ' mudou e o remendo da 3.3.0 não encaixa. Confira antes de aplicar.'; end if;
    v_novo := overlay(v_def placing r.depois from position(r.antes in v_def) for length(r.antes));
    execute v_novo;
  end loop;
end $$;

-- ------------------------------------------------------------
-- 9. QUEM CHAMA O QUÊ
-- ------------------------------------------------------------
revoke execute on function public.escala_hm(integer), public.escala_min(text), public.escala_dia(uuid, date), public.escala_vale(uuid),
  public.escala_faixas(uuid, jsonb), public.escala_avisar(uuid, integer[], integer), public.escala_mudar(jsonb, boolean), public.escala_nao_vai(),
  public.escala_dados(uuid, integer), public.escala_avisos_gerar() from public, anon, authenticated;
revoke execute on function public.escala_ler(uuid), public.escala_evento_salvar(jsonb), public.escala_confirmar(jsonb), public.escala_retirar(jsonb),
  public.escala_necessidade(jsonb) from public, anon;
grant execute on function public.escala_ler(uuid), public.escala_evento_salvar(jsonb), public.escala_confirmar(jsonb), public.escala_retirar(jsonb),
  public.escala_necessidade(jsonb) to authenticated;

insert into public.migracoes (id, descricao) values ('3.3.0_evento_com_escalas',
  'SOMA 3.3.0: evento com escalas na agenda, com dias e horários em matriz, presença por horário e confirmação por e-mail')
on conflict (id) do nothing;
