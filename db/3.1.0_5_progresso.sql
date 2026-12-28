-- ============================================================
-- SOMA 3.1.0 (5 de 6): A ABA PROGRESSO
--
--   . Só a própria pessoa e a cadeia de gestores acima dela veem. Nem o
--     Depto. de Pessoal nem admin.
--   . Compara a pessoa com ela mesma: o período escolhido e o anterior, do
--     mesmo tamanho. Sem nota geral, sem ranking, e nada daqui vira
--     ocorrência.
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
do $$ declare t text; begin
  foreach t in array array['soma_uso', 'doc_aberturas', 'github_eventos'] loop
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
  select coalesce(public.ato_humano() and public.portal_registro_atual() is not null and (p_reg = public.portal_registro_atual() or public.portal_registro_atual() in (select public.gestores_acima(p_reg))), false) $$;

create or replace function public.progresso_labio(p_reg integer, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select distinct (registrado_em at time zone 'America/Sao_Paulo')::date as dia from presencas where registro = p_reg and registrado_em >= public.acomp_ts(p_de, '00:00') and registrado_em < public.acomp_ts(p_ate + 1, '00:00')),
       s as (select date_trunc('week', dia)::date as sem from d group by 1), si as (select sem, sem - (row_number() over (order by sem))::integer * 7 as g from s),
       -- dias úteis seguidos: a segunda vem depois da sexta
       u as (select ((dia - date '2000-01-03') / 7) * 5 + extract(isodow from dia)::integer as i from d where extract(isodow from dia) < 6), ui as (select i, i - row_number() over (order by i) as g from u)
  select jsonb_build_object('dias', (select count(*) from d), 'por_semana', round((select count(*) from d)::numeric / greatest((p_ate - p_de + 1) / 7.0, 1), 1),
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
  select jsonb_build_object('sessoes', count(*), 'por_semana', round(count(*) / greatest((p_ate - greatest(p_de, (select min(inicio)::date from soma_uso)) + 1) / 7.0, 1), 1), 'minutos', round(avg(greatest(extract(epoch from ultimo - inicio) / 60, 1))::numeric, 0), 'dias', count(distinct (inicio at time zone 'America/Sao_Paulo')::date))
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

create or replace function public.progresso_ver(p_registro integer default null, p_base text default '3m')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := coalesce(p_registro, public.portal_registro_atual()); v_ate date := public.acomp_hoje(); v_de date; a_de date; a_ate date; v_ano date := public.acomp_hoje() - 364; v_seq integer; f text; v jsonb := '{}'; j jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not public.progresso_pode(v_reg) then return jsonb_build_object('status', 'sem_permissao'); end if;
  v_de := case p_base when '1m' then (v_ate - interval '1 month')::date + 1 when '3m' then (v_ate - interval '3 months')::date + 1 when '6m' then (v_ate - interval '6 months')::date + 1 when 'ano' then date_trunc('year', v_ate)::date end;
  if v_de is null then return jsonb_build_object('status', 'invalido', 'campo', 'base'); end if;
  a_ate := v_de - 1; a_de := v_de - (v_ate - v_de + 1);
  foreach f in array array['labio', 'agenda', 'atividades', 'documentos', 'soma', 'github', 'gestor'] loop
    execute format('select jsonb_build_object(''agora'', public.progresso_%1$I($1, $2, $3), ''antes'', public.progresso_%1$I($1, $4, $5))', f) into j using v_reg, v_de, v_ate, a_de, a_ate;
    v := v || jsonb_build_object(case f when 'labio' then 'laboratorio' else f end, j);
  end loop;
  -- semanas seguidas até agora: a desta semana ainda pode chegar
  with s as (select distinct date_trunc('week', registrado_em at time zone 'America/Sao_Paulo')::date as sem from presencas where registro = v_reg), i as (select sem, sem + (row_number() over (order by sem desc))::integer * 7 as g from s)
  select count(*) into v_seq from i where g = (select max(g) from i where sem = (select max(sem) from s)) and (select max(sem) from s) >= public.acomp_segunda(v_ate) - 7;
  return jsonb_build_object('status', 'ok', 'pessoa', public.pessoa_json(v_reg), 'sou_eu', v_reg = public.portal_registro_atual(), 'base', p_base, 'de', v_de, 'ate', v_ate, 'antes_de', a_de, 'antes_ate', a_ate, 'ingresso', (select data_ingresso from membros where registro = v_reg)) || v || jsonb_build_object(
    'sequencia_atual', coalesce(v_seq, 0),
    'horas', (select jsonb_agg(coalesce(x.n, 0) order by h) from generate_series(0, 23) h left join (select extract(hour from registrado_em at time zone 'America/Sao_Paulo')::integer as hh, count(*) as n from presencas where registro = v_reg and registrado_em >= public.acomp_ts(v_de, '00:00') group by 1) x on x.hh = h),
    'dias_da_semana', (select jsonb_agg(coalesce(x.n, 0) order by d) from generate_series(1, 7) d left join (select extract(isodow from registrado_em at time zone 'America/Sao_Paulo')::integer as dd, count(distinct (registrado_em at time zone 'America/Sao_Paulo')::date) as n from presencas where registro = v_reg and registrado_em >= public.acomp_ts(v_de, '00:00') group by 1) x on x.dd = d),
    'calendario', coalesce((select jsonb_object_agg(dia, n) from (select (registrado_em at time zone 'America/Sao_Paulo')::date as dia, count(*) as n from presencas where registro = v_reg and registrado_em >= public.acomp_ts(v_ano, '00:00') group by 1) x), '{}'::jsonb),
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
  return jsonb_build_object('apagadas', n);
end $$;

do $$ declare n text; begin
  for n in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'progresso\_%' or p.proname in ('soma_batida', 'doc_aberto', 'github_receber', 'github_chamar')) loop execute format('revoke all on function %s from public, anon, authenticated', n); end loop;
  grant execute on function public.progresso_ver(integer, text), public.soma_batida(uuid, integer), public.doc_aberto(uuid) to authenticated;
  grant execute on function public.github_receber(jsonb) to service_role;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.0_5_progresso',
  'SOMA 3.1.0: aba Progresso, para a pessoa e a cadeia de gestores; uso do SOMA, documentos abertos e eventos do GitHub')
on conflict (id) do nothing;
