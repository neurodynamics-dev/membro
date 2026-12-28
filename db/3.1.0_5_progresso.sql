-- ============================================================
-- SOMA 3.1.0 (5 de 6): A ABA PROGRESSO
--
--   . Veem a própria pessoa, a cadeia de gestores acima dela e o Depto. de
--     Pessoal. Admin fora disso não vê.
--   . Cada indicador tem uma meta. No que se compara entre pessoas (presença,
--     respostas, prazos), ela é a marca dos melhores 10% da equipe; no que
--     depende da função (volume de entregas, documentos, GitHub), é a
--     mediana do histórico da própria pessoa. A marca da equipe só existe
--     com pelo menos cinco pessoas, e nunca diz de quem é.
--   . Sem nota geral, sem ranking, e nada daqui vira ocorrência.
--   . Cada check-in é cruzado com a agenda da pessoa: reservado, quando
--     havia compromisso naquele horário no LABBIO ou sem lugar informado,
--     ou espontâneo. Compromisso online ou em outro lugar não reserva.
--   . Passa a contar daqui em diante o uso do SOMA (sessões e tempo) e os
--     documentos abertos. O GitHub entra pela função soma-github: só o
--     tipo do que foi feito, a data e o repositório, sem o texto de commit.
-- Pré-requisito: 3.1.0_4. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$ begin
  if to_regprocedure('public.grupo_regra(integer)') is null then raise exception using message = 'Falta aplicar a db/3.1.0_4_grupos_regras.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

create table if not exists public.soma_uso (
  sessao   uuid primary key,
  registro integer not null references public.membros(registro) on delete cascade,
  inicio   timestamptz not null default now(),
  ultimo   timestamptz not null default now(),
  telas    integer not null default 1
);
create index if not exists soma_uso_de on public.soma_uso (registro, inicio desc);
create table if not exists public.doc_aberturas (
  arquivo_id uuid not null references public.doc_arquivos(id) on delete cascade,
  registro   integer not null references public.membros(registro) on delete cascade,
  dia        date not null default (now() at time zone 'America/Sao_Paulo')::date,
  primary key (registro, dia, arquivo_id)
);
create table if not exists public.github_eventos (
  chave text primary key,         -- o mesmo evento chega duas vezes: conta uma
  conta text not null,            -- o login do GitHub, em minúsculas
  tipo  text not null check (tipo in ('commit', 'pr_aberto', 'pr_mesclado', 'revisao', 'issue_aberta', 'issue_fechada')),
  repo  text not null,
  em    timestamptz not null
);
create index if not exists github_eventos_de on public.github_eventos (conta, em desc);
-- a marca dos melhores 10% da equipe em cada indicador, refeita toda noite
create table if not exists public.progresso_equipe (
  base      text not null check (base in ('1m', '3m', '6m', 'ano')),
  indicador text not null,
  meta      numeric not null,
  pessoas   integer not null,
  em        timestamptz not null default now(),
  primary key (base, indicador)
);
do $$ declare t text; begin
  foreach t in array array['soma_uso', 'doc_aberturas', 'github_eventos', 'progresso_equipe'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- o que passa a contar ----------
-- uma batida por minuto com a tela à vista; meia hora sem batida, outra sessão
create or replace function public.soma_batida(p_sessao uuid, p_telas integer default 1)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); u soma_uso;
begin
  if v_reg is null or p_sessao is null or not public.conta_ativa() or not public.ato_humano() then return jsonb_build_object('status', 'nada'); end if;
  select * into u from soma_uso where sessao = p_sessao;
  if not found then
    -- mais de 60 sessões num dia não é gente
    if (select count(*) from soma_uso where registro = v_reg and inicio > now() - interval '1 day') < 60 then insert into soma_uso (sessao, registro, telas) values (p_sessao, v_reg, least(greatest(coalesce(p_telas, 1), 1), 500)) on conflict do nothing; end if;
    return jsonb_build_object('status', 'ok');
  end if;
  if u.registro <> v_reg or u.ultimo < now() - interval '30 minutes' then return jsonb_build_object('status', 'outra'); end if;
  update soma_uso set ultimo = now(), telas = least(greatest(telas, coalesce(p_telas, 1)), 500) where sessao = p_sessao;
  return jsonb_build_object('status', 'ok');
end $$;
create or replace function public.doc_aberto(p_arquivo uuid)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  if public.conta_ativa() and public.ato_humano() and public.portal_registro_atual() is not null and public.doc_pode_ler(p_arquivo) then
    insert into doc_aberturas (arquivo_id, registro) values (p_arquivo, public.portal_registro_atual()) on conflict do nothing; end if;
end $$;
-- só a função de borda soma-github grava aqui
create or replace function public.github_receber(p jsonb)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  insert into github_eventos (chave, conta, tipo, repo, em)
  select left(x ->> 'chave', 200), lower(x ->> 'conta'), x ->> 'tipo', left(x ->> 'repo', 200), (x ->> 'em')::timestamptz from jsonb_array_elements(p) x
   where coalesce(x ->> 'conta', '') <> '' and x ->> 'conta' !~ '\[bot\]$' and x ->> 'chave' is not null on conflict (chave) do nothing;
  get diagnostics n = row_count; return n;
end $$;

-- ============================================================
-- A LEITURA
-- ============================================================
create or replace function public.progresso_pode(p_reg integer)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.ato_humano() and public.portal_registro_atual() is not null and (p_reg = public.portal_registro_atual() or public.acomp_gere() or public.portal_registro_atual() in (select public.gestores_acima(p_reg))), false) $$;

create or replace function public.progresso_de(p_base text, p_ate date)
returns date language sql immutable as $$
  select case p_base when '1m' then (p_ate - interval '1 month')::date + 1 when '3m' then (p_ate - interval '3 months')::date + 1 when '6m' then (p_ate - interval '6 months')::date + 1 when 'ano' then date_trunc('year', p_ate)::date end $$;
-- as semanas de um período em que já dava para contar: depois da entrada da pessoa e do primeiro registro
create or replace function public.progresso_semanas(p_reg integer, p_de date, p_ate date, p_desde date)
returns numeric language sql stable security definer set search_path = public as $$
  select greatest((p_ate - greatest(p_de, p_desde, (select data_ingresso from membros where registro = p_reg)) + 1) / 7.0, 1) $$;

-- os compromissos com hora marcada: os que a pessoa criou e os convites que ela não recusou. Os horários são de Brasília
create or replace function public.progresso_compromissos(p_reg integer, p_de date, p_ate date)
returns table (evento_id uuid, dia date, inicio timestamp, fim timestamp, sala text, labbio boolean, resposta text, reserva boolean) language sql stable security definer set search_path = public as $$
  select e.id, d::date, d::date + e.hora_inicio, d::date + greatest(coalesce(e.hora_fim, e.hora_inicio), e.hora_inicio), coalesce(s.nome, nullif(btrim(e.local), '')), coalesce(s.labbio, false), case when e.owner_registro = p_reg then 'vou' else coalesce(p.resposta, 'pendente') end,
    coalesce(s.labbio, false) or (e.espaco_id is null and (e.local ~* 'labbio' or (coalesce(btrim(e.local), '') = '' and nullif(btrim(e.meet_url), '') is null)))
    from eventos e left join espacos s on s.id = e.espaco_id left join evento_participantes p on p.evento_id = e.id and p.registro = p_reg
   cross join lateral generate_series(greatest(e.data, p_de), least(coalesce(e.data_fim, e.data), e.data + 31, p_ate), interval '1 day') d
   where e.hora_inicio is not null and coalesce(e.status, '') <> 'Cancelado' and e.data <= p_ate and coalesce(e.data_fim, e.data) >= p_de and (e.owner_registro = p_reg or (p.registro is not null and p.resposta is distinct from 'nao')) $$;
-- cada check-in com o compromisso daquele horário, de meia hora antes do início até o fim. O QR da reunião geral vale onde ela for
create or replace function public.progresso_checkins(p_reg integer, p_de date, p_ate date)
returns table (id bigint, em timestamptz, dia date, origem text, evento_id uuid) language sql stable security definer set search_path = public as $$
  with c as materialized (select * from public.progresso_compromissos(p_reg, p_de, p_ate))
  select k.id, k.registrado_em, t.l::date, coalesce(k.origem, 'quiosque'), (select c.evento_id from c where (c.reserva or k.origem = 'reuniao') and c.dia = t.l::date and t.l >= c.inicio - interval '30 minutes' and t.l <= c.fim order by c.labbio desc, abs(extract(epoch from t.l - c.inicio)) limit 1)
    from presencas k cross join lateral (select k.registrado_em at time zone 'America/Sao_Paulo' as l) t
   where k.registro = p_reg and k.registrado_em >= public.acomp_ts(p_de, '00:00') and k.registrado_em < public.acomp_ts(p_ate + 1, '00:00') $$;

create or replace function public.progresso_labio(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select distinct (registrado_em at time zone 'America/Sao_Paulo')::date as dia from presencas where registro = p_reg and registrado_em >= public.acomp_ts(p_de, '00:00') and registrado_em < public.acomp_ts(p_ate + 1, '00:00')),
       s as (select date_trunc('week', dia)::date as sem from d group by 1), si as (select sem, sem - (row_number() over (order by sem))::integer * 7 as g from s),
       -- dias úteis seguidos: a segunda vem depois da sexta
       u as (select ((dia - date '2000-01-03') / 7) * 5 + extract(isodow from dia)::integer as i from d where extract(isodow from dia) < 6), ui as (select i, i - row_number() over (order by i) as g from u)
  select jsonb_build_object('dias', (select count(*) from d), 'por_semana', round((select count(*) from d)::numeric / public.progresso_semanas(p_reg, p_de, p_ate, (select min(registrado_em)::date from presencas)), 1),
    'checkins', (select count(*) from public.progresso_checkins(p_reg, p_de, p_ate)), 'reservados', (select count(*) from public.progresso_checkins(p_reg, p_de, p_ate) where evento_id is not null),
    'semanas_maior', coalesce((select max(n) from (select count(*) as n from si group by g) x), 0), 'dias_maior', coalesce((select max(n) from (select count(*) as n from ui group by g) x), 0)) $$;

create or replace function public.progresso_agenda(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  with c as (select p.resposta, e.data, s.labbio from evento_participantes p join eventos e on e.id = p.evento_id left join espacos s on s.id = e.espaco_id
              where p.registro = p_reg and e.owner_registro is distinct from p_reg and coalesce(e.status, '') <> 'Cancelado' and e.data between p_de and p_ate),
       g as (select r.id, exists (select 1 from reuniao_presencas q where q.reuniao_id = r.id and q.registro = p_reg) as foi, (select f.estado from reuniao_faltas f where f.reuniao_id = r.id and f.registro = p_reg) as f
               from reunioes_gerais r where r.estado = 'realizada' and r.data between p_de and p_ate and exists (select 1 from evento_participantes x where x.evento_id = r.evento_id and x.registro = p_reg))
  select jsonb_build_object('convites', count(*), 'sim', count(*) filter (where resposta = 'vou'), 'talvez', count(*) filter (where resposta = 'talvez'), 'nao', count(*) filter (where resposta = 'nao'), 'sem_resposta', count(*) filter (where coalesce(resposta, 'pendente') = 'pendente'),
    -- aderência: dos convites aceitos para uma sala do LABBIO, em quantos houve check-in no dia
    'aceitos_labbio', count(*) filter (where resposta = 'vou' and labbio), 'com_checkin', count(*) filter (where resposta = 'vou' and labbio and exists (select 1 from presencas k where k.registro = p_reg and (k.registrado_em at time zone 'America/Sao_Paulo')::date = c.data)),
    'gerais', (select count(*) from g), 'gerais_presente', (select count(*) from g where foi), 'gerais_justificadas', (select count(*) from g where not foi and f = 'aceita')) from c $$;

create or replace function public.progresso_atividades(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  with a as (select t.*, (t.concluida_em at time zone 'America/Sao_Paulo')::date as fim, (select count(*) from atividade_log l where l.atividade_id = t.id and l.campo = 'prazo' and l.de is not null) as mudou,
                    coalesce((select min(l.criado_em) from atividade_log l where l.atividade_id = t.id and l.campo = 'status' and l.para = 'fazendo'), t.criado_em) as comecou
               from atividades t where t.responsavel = p_reg and t.concluida_em >= public.acomp_ts(p_de, '00:00') and t.concluida_em < public.acomp_ts(p_ate + 1, '00:00'))
  select jsonb_build_object('concluidas', count(*), 'no_prazo', count(*) filter (where fim <= prazo), 'fora', count(*) filter (where fim > prazo), 'sem_prazo', count(*) filter (where prazo is null),
    'mudancas_de_prazo', round(avg(mudou), 1), 'ciclo_dias', round((percentile_cont(0.5) within group (order by extract(epoch from concluida_em - comecou) / 86400))::numeric, 1)) from a $$;

create or replace function public.progresso_documentos(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('criados', (select count(*) from doc_arquivos where autor = p_reg and criado_em >= t.a and criado_em < t.b), 'revisoes', (select count(*) from doc_revisoes where enviado_por = p_reg and not coalesce(importada, false) and enviado_em >= t.a and enviado_em < t.b),
    'revisados', (select count(*) from doc_revisoes where revisor = p_reg and estado in ('aprovada', 'devolvida') and revisado_em >= t.a and revisado_em < t.b), 'abertos', (select count(*) from doc_aberturas where registro = p_reg and dia between p_de and p_ate))
    from (select public.acomp_ts(p_de, '00:00') as a, public.acomp_ts(p_ate + 1, '00:00') as b) t $$;

create or replace function public.progresso_soma(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  -- a média por semana conta as semanas em que já havia registro
  select jsonb_build_object('sessoes', count(*), 'por_semana', round(count(*) / public.progresso_semanas(p_reg, p_de, p_ate, (select min(inicio)::date from soma_uso)), 1), 'minutos', round(avg(greatest(extract(epoch from ultimo - inicio) / 60, 1))::numeric, 0), 'dias', count(distinct (inicio at time zone 'America/Sao_Paulo')::date))
    from soma_uso where registro = p_reg and inicio >= public.acomp_ts(p_de, '00:00') and inicio < public.acomp_ts(p_ate + 1, '00:00') $$;

create or replace function public.progresso_github(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('commits', count(*) filter (where tipo = 'commit'), 'prs', count(*) filter (where tipo = 'pr_aberto'), 'mesclados', count(*) filter (where tipo = 'pr_mesclado'), 'revisoes', count(*) filter (where tipo = 'revisao'), 'issues', count(*) filter (where tipo in ('issue_aberta', 'issue_fechada')),
    'dias', count(distinct (em at time zone 'America/Sao_Paulo')::date), 'repos', count(distinct repo)) from github_eventos g
   where g.conta in (select lower(identificador) from contas_externas where registro = p_reg and provedor = 'github') and g.em >= public.acomp_ts(p_de, '00:00') and g.em < public.acomp_ts(p_ate + 1, '00:00') $$;

create or replace function public.progresso_gestor(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('semanas', count(*), 'entregas', count(*) filter (where a.entregas = 'SUFICIENTE'), 'assiduidade', count(*) filter (where a.assiduidade = 'SUFICIENTE'))
    from membro_reporte_avaliacoes a join reporte_ciclos c on c.id = a.ciclo_id join reportes r on r.id = a.reporte_id and r.enviado_em is not null where a.registro = p_reg and a.origem = 'direto' and c.semana between p_de and p_ate $$;

-- ---------- os indicadores com meta ----------
-- sentido: mais é melhor, ou menos é melhor. meta: a marca da equipe, ou o histórico da pessoa
create or replace function public.progresso_catalogo()
returns table (chave text, fonte text, sentido text, meta text) language sql immutable as $$
  values ('labio_semana', 'presencas', 'mais', 'equipe'), ('respostas', 'agenda', 'mais', 'equipe'), ('aderencia', 'presencas', 'mais', 'equipe'), ('reunioes', 'agenda', 'mais', 'equipe'),
         ('no_prazo', 'atividades', 'mais', 'equipe'), ('mudancas', 'atividades', 'menos', 'equipe'), ('concluidas', 'atividades', 'mais', 'historico'), ('ciclo', 'atividades', 'menos', 'historico'),
         ('documentos', 'documentos', 'mais', 'historico'), ('abertos', 'aberturas', 'mais', 'historico'), ('soma_semana', 'soma', 'mais', 'equipe'), ('github', 'github', 'mais', 'historico'),
         ('entregas', 'gestor', 'mais', 'equipe'), ('assiduidade', 'gestor', 'mais', 'equipe') $$;
create or replace function public.progresso_desde()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('presencas', (select min(registrado_em)::date from presencas), 'agenda', (select min(data) from eventos), 'atividades', (select min(criado_em)::date from atividades), 'documentos', (select min(criado_em)::date from doc_arquivos),
    'aberturas', (select min(dia) from doc_aberturas), 'soma', (select min(inicio)::date from soma_uso), 'github', (select min(em)::date from github_eventos), 'gestor', (select min(c.semana) from reporte_ciclos c join membro_reporte_avaliacoes a on a.ciclo_id = c.id)) $$;
create or replace function public.progresso_indicadores(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  with x as (select public.progresso_labio(p_reg, p_de, p_ate) as l, public.progresso_agenda(p_reg, p_de, p_ate) as g, public.progresso_atividades(p_reg, p_de, p_ate) as a, public.progresso_documentos(p_reg, p_de, p_ate) as d,
                    public.progresso_soma(p_reg, p_de, p_ate) as s, public.progresso_github(p_reg, p_de, p_ate) as h, public.progresso_gestor(p_reg, p_de, p_ate) as q)
  select jsonb_build_object('labio_semana', l -> 'por_semana', 'respostas', round(100.0 * ((g ->> 'convites')::numeric - (g ->> 'sem_resposta')::numeric) / nullif((g ->> 'convites')::numeric, 0)),
    'aderencia', round(100.0 * (g ->> 'com_checkin')::numeric / nullif((g ->> 'aceitos_labbio')::numeric, 0)), 'reunioes', round(100.0 * (g ->> 'gerais_presente')::numeric / nullif((g ->> 'gerais')::numeric - (g ->> 'gerais_justificadas')::numeric, 0)),
    'no_prazo', round(100.0 * (a ->> 'no_prazo')::numeric / nullif((a ->> 'no_prazo')::numeric + (a ->> 'fora')::numeric, 0)), 'mudancas', a -> 'mudancas_de_prazo', 'concluidas', a -> 'concluidas', 'ciclo', a -> 'ciclo_dias',
    'documentos', (d ->> 'criados')::numeric + (d ->> 'revisoes')::numeric, 'abertos', d -> 'abertos', 'soma_semana', s -> 'por_semana',
    'github', case when exists (select 1 from contas_externas where registro = p_reg and provedor = 'github') then (h ->> 'commits')::numeric + (h ->> 'prs')::numeric + (h ->> 'revisoes')::numeric + (h ->> 'issues')::numeric end,
    'entregas', round(100.0 * (q ->> 'entregas')::numeric / nullif((q ->> 'semanas')::numeric, 0)), 'assiduidade', round(100.0 * (q ->> 'assiduidade')::numeric / nullif((q ->> 'semanas')::numeric, 0))) from x $$;

-- a marca dos melhores 10%: precisa de cinco pessoas com leitura, para não apontar ninguém
create or replace function public.progresso_equipe_calcular()
returns integer language plpgsql volatile security definer set search_path = public as $$
declare v_ate date := public.acomp_hoje();
begin
  delete from progresso_equipe;
  insert into progresso_equipe (base, indicador, meta, pessoas)
  select b.b, c.chave, round((case c.sentido when 'mais' then percentile_cont(0.9) within group (order by (i.j ->> c.chave)::numeric) else percentile_cont(0.1) within group (order by (i.j ->> c.chave)::numeric) end)::numeric, 1), count(i.j ->> c.chave)
    from unnest(array['1m', '3m', '6m', 'ano']) b(b) cross join membros m cross join lateral (select public.progresso_indicadores(m.registro, public.progresso_de(b.b, v_ate), v_ate) as j offset 0) i cross join public.progresso_catalogo() c
   where public.membro_na_equipe(m.status) group by b.b, c.chave, c.sentido having count(i.j ->> c.chave) >= 5;
  -- quando nem os melhores 10% saíram do zero, não há marca
  delete from progresso_equipe q using public.progresso_catalogo() c where c.chave = q.indicador and c.sentido = 'mais' and q.meta = 0;
  return (select count(*) from progresso_equipe);
end $$;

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
  with s as (select distinct date_trunc('week', registrado_em at time zone 'America/Sao_Paulo')::date as sem from presencas where registro = v_reg), i as (select sem, sem + (row_number() over (order by sem desc))::integer * 7 as g from s)
  select count(*) into v_seq from i where g = (select max(g) from i where sem = (select max(sem) from s)) and (select max(sem) from s) >= public.acomp_segunda(v_ate) - 7;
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

-- um dia do calendário: cada check-in, com a hora, a forma e o compromisso daquele horário, e o que estava na agenda. O nome do
-- compromisso só vai para quem já o vê na agenda
create or replace function public.progresso_dia(p_registro integer, p_dia date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := coalesce(p_registro, public.portal_registro_atual()); a timestamptz := public.acomp_ts(p_dia, '00:00'); b timestamptz := public.acomp_ts(p_dia + 1, '00:00');
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.progresso_pode(v_reg) then return jsonb_build_object('status', 'sem_permissao'); end if;
  if p_dia is null or p_dia > public.acomp_hoje() or p_dia < public.acomp_hoje() - 400 then return jsonb_build_object('status', 'invalido', 'campo', 'dia'); end if;
  return jsonb_build_object('status', 'ok', 'dia', p_dia,
    'checkins', coalesce((select jsonb_agg(jsonb_build_object('em', k.em, 'origem', k.origem, 'reservado', k.evento_id is not null, 'compromisso', case when public.agenda_pode_ver(k.evento_id) then (select coalesce(nullif(btrim(e.titulo), ''), e.tipo) from eventos e where e.id = k.evento_id) end) order by k.em) from public.progresso_checkins(v_reg, p_dia, p_dia) k), '[]'::jsonb),
    'agenda', coalesce((select jsonb_agg(jsonb_build_object('evento', case when public.agenda_pode_ver(c.evento_id) then c.evento_id end, 'titulo', case when public.agenda_pode_ver(c.evento_id) then coalesce(nullif(btrim(e.titulo), ''), e.tipo) end, 'inicio', to_char(c.inicio, 'HH24:MI'), 'fim', to_char(c.fim, 'HH24:MI'),
        'sala', c.sala, 'labbio', c.labbio, 'resposta', c.resposta, 'passou', c.fim < now() at time zone 'America/Sao_Paulo', 'checkin', exists (select 1 from public.progresso_checkins(v_reg, p_dia, p_dia) k where k.evento_id = c.evento_id or (c.labbio and k.em at time zone 'America/Sao_Paulo' <= c.fim))) order by c.inicio)
      from public.progresso_compromissos(v_reg, p_dia, p_dia) c join eventos e on e.id = c.evento_id), '[]'::jsonb),
    'atividades', (select count(*) from atividades where responsavel = v_reg and concluida_em >= a and concluida_em < b), 'documentos', (select count(*) from doc_revisoes where enviado_por = v_reg and not coalesce(importada, false) and enviado_em >= a and enviado_em < b) + (select count(*) from doc_arquivos where autor = v_reg and criado_em >= a and criado_em < b),
    'soma_minutos', coalesce((select round(sum(greatest(extract(epoch from ultimo - inicio) / 60, 1))) from soma_uso where registro = v_reg and inicio >= a and inicio < b), 0),
    'github', (select count(*) from github_eventos where conta in (select lower(identificador) from contas_externas where registro = v_reg and provedor = 'github') and em >= a and em < b));
end $$;

-- chama a função de borda soma-github para buscar o que algum aviso perdeu. Sem o segredo no cofre (soma_github_segredo),
-- a integração está desligada. A primeira carga: select public.github_chamar(365)
create or replace function public.github_chamar(p_dias integer default 3, p_repo text default null)
returns bigint language plpgsql volatile security definer set search_path = public as $$
declare v_s text; v_url text; v_id bigint;
begin
  if to_regnamespace('net') is null or to_regnamespace('vault') is null then return null; end if;
  execute 'select max(decrypted_secret) filter (where name = ''soma_github_segredo''), max(decrypted_secret) filter (where name = ''soma_url_projeto'') from vault.decrypted_secrets' into v_s, v_url;
  if v_s is null then return null; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 120000)' into v_id
    using rtrim(coalesce(v_url, 'https://rxzmkyjttzzpwtodqkve.supabase.co'), '/') || '/functions/v1/soma-github', jsonb_strip_nulls(jsonb_build_object('dias', p_dias, 'repo', p_repo)), jsonb_build_object('Content-Type', 'application/json', 'x-soma-github', v_s);
  return v_id;
end $$;

-- guarda treze meses de uso; o GitHub e os documentos ficam
create or replace function public.progresso_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  delete from soma_uso where inicio < now() - interval '400 days'; get diagnostics n = row_count;
  -- a rotina passa de 15 em 15 minutos; a busca do GitHub, só na passada das 3h
  if extract(hour from (now() at time zone 'America/Sao_Paulo')) = 3 and extract(minute from (now() at time zone 'America/Sao_Paulo')) < 15 then perform public.github_chamar(); end if;
  if not exists (select 1 from progresso_equipe where em > now() - case when extract(hour from (now() at time zone 'America/Sao_Paulo')) = 3 then interval '20 hours' else interval '30 hours' end) then perform public.progresso_equipe_calcular(); end if;
  return jsonb_build_object('apagadas', n);
end $$;

do $$ declare n text; begin
  for n in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'progresso\_%' or p.proname in ('soma_batida', 'doc_aberto', 'github_receber', 'github_chamar')) loop execute format('revoke all on function %s from public, anon, authenticated', n); end loop;
  grant execute on function public.progresso_ver(integer, text), public.progresso_dia(integer, date), public.soma_batida(uuid, integer), public.doc_aberto(uuid) to authenticated;
  grant execute on function public.github_receber(jsonb) to service_role;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.0_5_progresso',
  'SOMA 3.1.0: aba Progresso, para a pessoa, a cadeia de gestores e o Depto. de Pessoal, com metas; uso do SOMA, documentos abertos e eventos do GitHub')
on conflict (id) do nothing;
