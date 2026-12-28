-- ============================================================
-- SOMA 3.1.1, PARTE 2: DIAS PERTO DE FERIADO
--
--   . O calendário da equipe ganha dois tipos: 'facultativo' (ponto
--     facultativo) e 'emenda' (véspera, dia seguinte e fim de semana que
--     encostam num feriado). São dias com pouca gente: a tela avisa ao marcar
--     um evento, e a falta neles não quebra a sequência de check-in.
--   . Três regras, uma para cada dia útil sem check-in:
--       feriado .................. não conta nem quebra (como antes);
--       facultativo e emenda ..... o check-in conta, a falta não quebra;
--       dia comum ................ a falta quebra.
--     Nas semanas seguidas, a semana sem check-in que tem um desses dias não
--     conta nem quebra. O placar do LABBIO e o Progresso contam pela mesma
--     função: até aqui, o Progresso não conhecia feriado.
--   . A reunião geral prevista aparece no calendário da equipe. Confirmada,
--     dá lugar ao evento; cancelada, sai.
--   . O Projects não muda: só 'feriado' tira o dia da capacidade.
-- Pré-requisitos: 3.1.0_3 e 3.1.0_5. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.reuniao_salvar(jsonb)') is null or to_regprocedure('public.progresso_ver(integer,text)') is null then raise exception using message = 'Falta aplicar a db/3.1.0_3 e a db/3.1.0_5 antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- a chave já existe em produção: é por ela que um item de origem conhecida se atualiza
alter table public.calendario_itens add column if not exists chave text;
create unique index if not exists idx_calitens_chave on public.calendario_itens (chave) where chave is not null;

-- os dias do calendário da equipe em que não se espera a pessoa
create or replace function public.calendario_folgas(p_de date, p_ate date)
returns table (dia date, feriado boolean) language sql stable security definer set search_path = public as $$
  select d::date, bool_or(ci.tipo = 'feriado')
    from calendario_itens ci cross join lateral generate_series(greatest(ci.data_inicio, p_de), least(coalesce(ci.data_fim, ci.data_inicio), p_ate), interval '1 day') d
   where ci.registro is null and ci.tipo in ('feriado', 'facultativo', 'emenda') and ci.data_inicio <= p_ate and coalesce(ci.data_fim, ci.data_inicio) >= p_de
   group by 1 $$;

-- dias úteis seguidos com check-in, de uma pessoa ou de todas. n conta os dias em que a falta quebraria:
-- dois check-ins são da mesma sequência se não há nenhum entre eles. viva: nenhum depois do último, sem contar hoje
create or replace function public.checkin_sequencias(p_de date, p_ate date, p_reg integer default null)
returns table (registro integer, fim date, tam integer, viva boolean) language sql stable security definer set search_path = public as $$
  with u as materialized (
    select d::date as dia, f.dia is null as exige, count(*) filter (where f.dia is null) over (order by d) as n
      from generate_series(p_de, p_ate, interval '1 day') d left join public.calendario_folgas(p_de, p_ate) f on f.dia = d::date
     where extract(isodow from d) < 6 and not coalesce(f.feriado, false)
  ), v as (
    select distinct k.registro as reg, (k.registrado_em at time zone 'America/Sao_Paulo')::date as dia from presencas k
     where k.registro is not null and (p_reg is null or k.registro = p_reg) and k.registrado_em >= p_de::timestamp at time zone 'America/Sao_Paulo' and k.registrado_em < (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo'
  ), m as (
    select v.reg, u.dia, u.n, u.n - u.exige::integer > lag(u.n) over (partition by v.reg order by u.dia) as nova from v join u on u.dia = v.dia
  ), i as (
    select m.reg, m.dia, m.n, count(*) filter (where m.nova) over (partition by m.reg order by m.dia) as g from m
  )
  select i.reg, max(i.dia), count(*)::integer, max(i.n) >= coalesce((select max(u.n) from u where u.dia < p_ate), 0) from i group by i.reg, i.g $$;

-- semanas seguidas com check-in de uma pessoa; a desta semana ainda pode chegar
create or replace function public.checkin_semanas(p_reg integer, p_de date, p_ate date)
returns table (tam integer, viva boolean) language sql stable security definer set search_path = public as $$
  with v as (
    select distinct date_trunc('week', registrado_em at time zone 'America/Sao_Paulo')::date as sem from presencas
     where registro = p_reg and registrado_em >= p_de::timestamp at time zone 'America/Sao_Paulo' and registrado_em < (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo'
  ), t as (
    select distinct date_trunc('week', f.dia)::date as sem from public.calendario_folgas((select min(sem) from v), p_ate + 6) f where extract(isodow from f.dia) < 6
  ), w as (
    select s::date as sem, v.sem is not null as veio, count(*) filter (where v.sem is null and t.sem is null and s::date < date_trunc('week', p_ate)::date) over (order by s) as g
      from generate_series((select min(sem) from v), date_trunc('week', p_ate), interval '7 days') s left join v on v.sem = s::date left join t on t.sem = s::date
  )
  select count(*)::integer, g = (select max(g) from w) from w where veio group by g $$;

-- o placar do LABBIO
create or replace function public.labbio_placar(p_limite integer default 10)
returns jsonb language sql stable security definer set search_path = public as $$
  with par as (
    select (now() at time zone 'America/Sao_Paulo')::date as hoje,
           date_trunc('month', now() at time zone 'America/Sao_Paulo')::date as mes0,
           public.portal_registro_atual() as eu
  ), vis as (
    select distinct p.registro, (p.registrado_em at time zone 'America/Sao_Paulo')::date as dia
      from presencas p, par
     where p.registrado_em >= (par.hoje - 400)::timestamp at time zone 'America/Sao_Paulo'
  ), seq as (
    select s.registro, coalesce(max(s.tam) filter (where s.viva), 0) as atual, max(s.tam) as recorde
      from par, public.checkin_sequencias(par.hoje - 400, par.hoje) s group by s.registro
  ), rank as (
    select registro, count(*)::integer as dias, max(dia) as ultimo
      from vis, par where dia >= par.mes0 group by registro
  ), ativos as (
    select registro, nome from membros where status in ('Ativo','Em pausa / avaliação','Sob demanda')
  )
  select case when auth.uid() is null then null else jsonb_build_object(
    'mes', to_char((select mes0 from par), 'YYYY-MM'),
    'dias_uteis_mes', (select count(*) from par, generate_series(par.mes0, par.hoje, interval '1 day') d
                        where extract(isodow from d) < 6 and not exists (select 1 from public.calendario_folgas(par.mes0, par.hoje) f where f.dia = d::date)),
    'ranking', coalesce((select jsonb_agg(jsonb_build_object('registro', r.registro, 'nome', a.nome, 'dias', r.dias)
                                          order by r.dias desc, r.ultimo desc, a.nome)
                  from (select rank.* from rank join ativos using (registro)
                         order by dias desc, ultimo desc limit greatest(p_limite,1)) r
                  join ativos a using (registro)), '[]'::jsonb),
    'sequencias', coalesce((select jsonb_agg(jsonb_build_object('registro', s.registro, 'nome', a.nome, 'atual', s.atual, 'recorde', s.recorde)
                                             order by s.atual desc, s.recorde desc, a.nome)
                  from (select seq.* from seq join ativos using (registro) where atual > 0
                         order by atual desc, recorde desc limit greatest(p_limite,1)) s
                  join ativos a using (registro)), '[]'::jsonb),
    'eu', case when (select eu from par) is null then null else jsonb_build_object(
      'dias', coalesce((select dias from rank where registro = (select eu from par)), 0),
      'posicao', (select pos from (select registro, rank() over (order by dias desc) as pos from rank) z where registro = (select eu from par)),
      'atual', coalesce((select atual from seq where registro = (select eu from par)), 0),
      'recorde', coalesce((select recorde from seq where registro = (select eu from par)), 0)) end) end;
$$;

-- o Progresso
create or replace function public.progresso_labio(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select distinct (registrado_em at time zone 'America/Sao_Paulo')::date as dia from presencas where registro = p_reg and registrado_em >= public.acomp_ts(p_de, '00:00') and registrado_em < public.acomp_ts(p_ate + 1, '00:00'))
  select jsonb_build_object('dias', (select count(*) from d), 'por_semana', round((select count(*) from d)::numeric / public.progresso_semanas(p_reg, p_de, p_ate, (select min(registrado_em)::date from presencas)), 1),
    'checkins', (select count(*) from public.progresso_checkins(p_reg, p_de, p_ate)), 'reservados', (select count(*) from public.progresso_checkins(p_reg, p_de, p_ate) where evento_id is not null),
    'semanas_maior', coalesce((select max(tam) from public.checkin_semanas(p_reg, p_de, p_ate)), 0), 'dias_maior', coalesce((select max(tam) from public.checkin_sequencias(p_de, p_ate, p_reg)), 0)) $$;

create or replace function public.progresso_ver(p_registro integer default null, p_base text default '3m')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := coalesce(p_registro, public.portal_registro_atual()); v_ate date := public.acomp_hoje(); v_de date; a_de date; a_ate date; v_ano date := public.acomp_hoje() - 364; v_seq integer; f text; v jsonb := '{}'; j jsonb;
  v_desde jsonb := public.progresso_desde(); v_tam integer; v_ini date; k integer; v_jan jsonb := '[]'; v_ing date;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.progresso_pode(v_reg) then return jsonb_build_object('status', 'sem_permissao'); end if;
  v_de := public.progresso_de(p_base, v_ate);
  if v_de is null then return jsonb_build_object('status', 'invalido', 'campo', 'base'); end if;
  a_ate := v_de - 1; a_de := v_de - (v_ate - v_de + 1);
  foreach f in array array['labio', 'agenda', 'atividades', 'documentos', 'soma', 'github', 'gestor'] loop
    execute format('select jsonb_build_object(''agora'', public.progresso_%1$I($1, $2, $3), ''antes'', public.progresso_%1$I($1, $4, $5))', f) into j using v_reg, v_de, v_ate, a_de, a_ate;
    v := v || jsonb_build_object(case f when 'labio' then 'laboratorio' else f end, j);
  end loop;
  -- os períodos anteriores do mesmo tamanho, até seis: a mediana deles é a meta do histórico. Só conta o período inteiro depois
  -- da entrada da pessoa e do primeiro registro daquela fonte
  v_tam := v_ate - v_de + 1; v_ing := (select data_ingresso from membros where registro = v_reg); v_ini := greatest(v_ing, (select min(x.value::date) from jsonb_each_text(v_desde) x));
  for k in 1..6 loop
    exit when v_ini is null or v_de - k * v_tam < v_ini;
    v_jan := v_jan || jsonb_build_object('de', v_de - k * v_tam, 'ate', v_ate - k * v_tam, 'v', public.progresso_indicadores(v_reg, v_de - k * v_tam, v_ate - k * v_tam));
  end loop;
  j := public.progresso_indicadores(v_reg, v_de, v_ate);
  v := v || jsonb_build_object('indicadores', (
    select jsonb_object_agg(c.chave, jsonb_build_object('valor', j -> c.chave, 'sentido', c.sentido, 'serie', w.serie, 'antes', w.serie -> 0 -> 'valor', 'historico', w.historico, 'equipe', q.meta, 'pessoas', q.pessoas,
             'meta_de', case when c.meta = 'equipe' and q.meta is not null then 'equipe' when w.historico is not null then 'historico' when q.meta is not null then 'equipe' end))
      from public.progresso_catalogo() c left join progresso_equipe q on q.base = p_base and q.indicador = c.chave
      cross join lateral (select coalesce(jsonb_agg(jsonb_build_object('de', y.x -> 'de', 'ate', y.x -> 'ate', 'valor', y.x -> 'v' -> c.chave) order by y.n), '[]'::jsonb) as serie,
             case when count(y.x -> 'v' ->> c.chave) >= 2 then nullif(round((percentile_cont(0.5) within group (order by (y.x -> 'v' ->> c.chave)::numeric))::numeric, 1), case c.sentido when 'mais' then 0 end) end as historico
        from jsonb_array_elements(v_jan) with ordinality y(x, n) where (y.x ->> 'de')::date >= (v_desde ->> c.fonte)::date) w));
  -- semanas seguidas até agora: a desta semana ainda pode chegar
  v_seq := coalesce((select max(tam) from public.checkin_semanas(v_reg, date '2000-01-01', v_ate) where viva), 0);
  return jsonb_build_object('status', 'ok', 'pessoa', public.pessoa_json(v_reg), 'sou_eu', v_reg = public.portal_registro_atual(), 'base', p_base, 'de', v_de, 'ate', v_ate, 'antes_de', a_de, 'antes_ate', a_ate, 'ingresso', (select data_ingresso from membros where registro = v_reg)) || v || jsonb_build_object(
    'sequencia_atual', coalesce(v_seq, 0),
    'horas', (select jsonb_agg(coalesce(x.n, 0) order by h) from generate_series(0, 23) h left join (select extract(hour from registrado_em at time zone 'America/Sao_Paulo')::integer as hh, count(*) as n from presencas where registro = v_reg and registrado_em >= public.acomp_ts(v_de, '00:00') group by 1) x on x.hh = h),
    'dias_da_semana', (select jsonb_agg(coalesce(x.n, 0) order by d) from generate_series(1, 7) d left join (select extract(isodow from registrado_em at time zone 'America/Sao_Paulo')::integer as dd, count(distinct (registrado_em at time zone 'America/Sao_Paulo')::date) as n from presencas where registro = v_reg and registrado_em >= public.acomp_ts(v_de, '00:00') group by 1) x on x.dd = d),
    -- por dia: quantos check-ins, quantos com o horário reservado e, sem nenhum, se havia compromisso aceito no LABBIO
    'calendario', coalesce((select jsonb_object_agg(coalesce(x.dia, y.dia), jsonb_strip_nulls(jsonb_build_object('n', x.n, 'r', nullif(x.r, 0), 'f', case when x.dia is null then 1 end)))
        from (select dia, count(*) as n, count(evento_id) as r from public.progresso_checkins(v_reg, v_ano, v_ate) group by dia) x
        full join (select distinct dia from public.progresso_compromissos(v_reg, v_ano, v_ate) where labbio and resposta = 'vou' and (dia < v_ate or fim < now() at time zone 'America/Sao_Paulo')) y on y.dia = x.dia), '{}'::jsonb),
    'pendentes', (select jsonb_build_object('total', count(*), 'atrasadas', count(*) filter (where prazo < v_ate), 'na_fila', count(*) filter (where status in ('backlog', 'a_fazer')), 'fazendo', count(*) filter (where status = 'fazendo'), 'revisao', count(*) filter (where status = 'revisao')) from atividades where responsavel = v_reg and status <> 'concluida' and not coalesce(arquivada, false)),
    'repos', coalesce((select jsonb_agg(jsonb_build_object('repo', repo, 'n', n) order by n desc) from (select repo, count(*) as n from github_eventos where conta in (select lower(identificador) from contas_externas where registro = v_reg and provedor = 'github') and em >= public.acomp_ts(v_de, '00:00') group by repo order by 2 desc limit 8) x), '[]'::jsonb),
    'conta_github', (select identificador from contas_externas where registro = v_reg and provedor = 'github'),
    'desde', jsonb_build_object('soma', (select min(inicio) from soma_uso), 'documentos', (select min(dia) from doc_aberturas), 'github', (select min(em) from github_eventos)),
    -- o histórico: doze meses, mês a mês
    'meses', (select jsonb_agg(jsonb_build_object('mes', m::date, 'laboratorio', (select count(distinct (registrado_em at time zone 'America/Sao_Paulo')::date) from presencas where registro = v_reg and registrado_em at time zone 'America/Sao_Paulo' >= m and registrado_em at time zone 'America/Sao_Paulo' < m + interval '1 month'),
        'atividades', (select count(*) from atividades where responsavel = v_reg and concluida_em at time zone 'America/Sao_Paulo' >= m and concluida_em at time zone 'America/Sao_Paulo' < m + interval '1 month'), 'soma', (select count(*) from soma_uso where registro = v_reg and inicio at time zone 'America/Sao_Paulo' >= m and inicio at time zone 'America/Sao_Paulo' < m + interval '1 month'),
        'github', (select count(*) from github_eventos where conta in (select lower(identificador) from contas_externas where registro = v_reg and provedor = 'github') and em at time zone 'America/Sao_Paulo' >= m and em at time zone 'America/Sao_Paulo' < m + interval '1 month')) order by m)
      from generate_series(date_trunc('month', v_ate) - interval '11 months', date_trunc('month', v_ate), interval '1 month') m));
end $$;

-- a agenda: a cor dos tipos novos
create or replace function public.agenda_itens_para(p_reg integer, p_gestor boolean, p_de date, p_ate date)
returns setof public.agenda_item language sql stable security definer set search_path = public as $$
  select 'ev:' || e.id::text, 'evento', e.id,
         coalesce(t.categoria, e.categoria, 'reuniao'),
         e.tipo, e.titulo, coalesce(nullif(e.cor,''), pd.cor, t.cor, '#2DD4BF'),
         e.data, coalesce(e.data_fim, e.data), e.hora_inicio, e.hora_fim, (e.hora_inicio is null),
         coalesce(esp.nome, e.local), e.meet_url, e.pauta, e.numero, e.serie_id,
         coalesce(e.recorrencia,'Única'), e.scrum, e.grupo_scrum, e.owner_registro,
         (p_reg is not null and e.owner_registro = p_reg),
         (meu.registro is not null),
         meu.resposta,
         (select count(*)::integer from evento_participantes x where x.evento_id = e.id),
         (select count(*)::integer from evento_participantes x where x.evento_id = e.id and x.resposta = 'vou'),
         coalesce(e.visibilidade,'convidados')
    from eventos e
    left join evento_tipos t   on t.nome = e.tipo
    left join agenda_predefinidos pd on pd.id = e.predefinido_id
    left join espacos      esp on esp.id = e.espaco_id
    left join evento_participantes meu on meu.evento_id = e.id and meu.registro = p_reg
   where e.data <= p_ate and coalesce(e.data_fim, e.data) >= p_de
     and coalesce(e.status,'Preparação') <> 'Cancelado'
     and ( coalesce(e.visibilidade,'convidados') = 'equipe'
        or coalesce(p_gestor,false)
        or (p_reg is not null and (e.owner_registro = p_reg or meu.registro is not null)) )

  union all

  select 'mk:' || ci.id::text, 'marco', ci.id, 'marco', ci.tipo, ci.titulo,
         case ci.tipo when 'ferias'            then '#4C6FBF'
                      when 'processo_seletivo' then '#A78BFA'
                      when 'prazo'             then '#F5C36A'
                      when 'feriado'           then '#F1806F'
                      when 'facultativo'       then '#F1806F'
                      when 'equipe'            then '#CEDC00'
                      when 'reuniao_geral'     then '#CEDC00'
                      when 'ufmg'              then '#7FA7F2'
                      when 'evento'            then '#A78BFA'
                      else '#8E8E93' end,
         ci.data_inicio, coalesce(ci.data_fim, ci.data_inicio),
         null::time, null::time, true,
         null::text, null::text, ci.observacao, null::integer, null::uuid, 'Única',
         null::text, null::text, ci.registro,
         (p_reg is not null and ci.registro = p_reg), false, null::text, 0, 0,
         case when ci.registro is null then 'equipe' else 'privado' end
    from calendario_itens ci
   where ci.data_inicio <= p_ate
     and coalesce(ci.data_fim, ci.data_inicio) >= p_de
     and (ci.registro is null or coalesce(p_gestor,false) or ci.registro = p_reg)

  union all

  select 'au:' || a.id::text, 'ausencia', a.id, 'ausencia', a.tipo,
         case a.tipo when 'ferias' then 'Férias'
                     when 'afastamento' then 'Afastamento'
                     when 'no_lab' then 'No LABBIO'
                     when 'remoto' then 'Trabalho remoto'
                     when 'ausente' then 'Temporariamente ausente'
                     else 'Não perturbe' end,
         case a.tipo when 'ferias' then '#4C6FBF'
                     when 'afastamento' then '#F1806F'
                     when 'no_lab' then '#4ADE97'
                     when 'remoto' then '#7FA7F2'
                     when 'ausente' then '#F5C36A'
                     else '#F1806F' end,
         (a.inicio at time zone 'America/Sao_Paulo')::date,
         ((a.fim - interval '1 second') at time zone 'America/Sao_Paulo')::date,
         case when a.dia_inteiro then null else (a.inicio at time zone 'America/Sao_Paulo')::time end,
         case when a.dia_inteiro then null else (a.fim    at time zone 'America/Sao_Paulo')::time end,
         a.dia_inteiro,
         null::text, null::text, a.observacao, null::integer, null::uuid, 'Única',
         null::text, null::text, a.registro,
         (p_reg is not null and a.registro = p_reg), false, null::text, 0, 0,
         case when a.tipo in ('ferias','afastamento') then 'privado' else 'equipe' end
    from agenda_ausencias a
   where a.fim    >  (p_de::timestamp        at time zone 'America/Sao_Paulo')
     and a.inicio <  ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo')
     and ( a.tipo in ('no_lab','remoto','ausente','nao_perturbe')
        or coalesce(p_gestor,false)
        or a.registro = p_reg );$$;

-- a reunião geral prevista no calendário da equipe
create or replace function public.reuniao_no_calendario()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from calendario_itens where chave = 'reuniao:' || old.id;
  elsif new.estado <> 'prevista' then
    delete from calendario_itens where chave = 'reuniao:' || new.id;
  else
    insert into calendario_itens (titulo, tipo, data_inicio, data_fim, observacao, chave)
    values (new.titulo || ' (prevista)', 'reuniao_geral', new.data, new.data, format('Das %s às %s, a confirmar.', to_char(new.hora_inicio, 'HH24:MI'), to_char(new.hora_fim, 'HH24:MI')), 'reuniao:' || new.id)
    on conflict (chave) where chave is not null do update set titulo = excluded.titulo, tipo = excluded.tipo, data_inicio = excluded.data_inicio, data_fim = excluded.data_fim, observacao = excluded.observacao;
  end if;
  return null;
end $$;
drop trigger if exists reuniao_no_calendario on public.reunioes_gerais;
create trigger reuniao_no_calendario after insert or delete or update of titulo, data, hora_inicio, hora_fim, estado on public.reunioes_gerais for each row execute function public.reuniao_no_calendario();
update public.reunioes_gerais set titulo = titulo where estado = 'prevista';

do $$ declare n text; begin
  foreach n in array array['calendario_folgas(date,date)', 'checkin_sequencias(date,date,integer)', 'checkin_semanas(integer,date,date)', 'reuniao_no_calendario()'] loop execute format('revoke all on function public.%s from public, anon, authenticated', n); end loop;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.1_2_dias_perto_de_feriado',
  'SOMA 3.1.1: ponto facultativo e dias perto de feriado no calendário, com tolerância nas sequências de check-in, e a reunião geral prevista no calendário')
on conflict (id) do nothing;
