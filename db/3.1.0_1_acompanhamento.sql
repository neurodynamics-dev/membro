-- ============================================================
-- SOMA 3.1.0 (1 de 6): FERRAMENTAS DE ACOMPANHAMENTO
--
--   . Cinco ferramentas numa seção só: reporte de liderança, PCM, PERMA,
--     recadastro e inventário. Cada uma tem um painel, e o painel é só do
--     grupo do Depto. de Pessoal (acomp_gere).
--   . PCM e PERMA funcionam por RODADA: abre, tem prazo e fecha. Quem
--     respondeu fica em acomp_envios; o que foi respondido, em
--     acomp_respostas, sem autor nem hora. Ao fechar, as respostas são
--     regravadas fora de ordem, e só então o resultado aparece.
--   . EXCEÇÃO: um prazo ou uma dispensa para uma pessoa. O id dela é o
--     link separado, que só abre na conta da própria pessoa.
--   . O reporte passa a ser de quem tem liderado, e ganha semanas ligadas e
--     desligadas uma a uma, com início e fim próprios.
--   . O recadastro pode ser periódico, pelo tempo de equipe, ou campanha
--     com data para começar. A campanha de inventário também se agenda.
--   . Os e-mails do reporte, da PCM, da PERMA e do recadastro têm fila
--     própria (acomp_emails) e uma chave por ferramenta. O aviso do portal
--     e do aparelho não depende dela. O inventário já tem os e-mails do
--     patrimônio.
--
-- PCM e PERMA nascem DESLIGADAS, e os E-MAILS de todas também: o Pessoal
-- liga na gestão de cada ferramenta. O reporte que estava suspenso sem
-- data de volta passa a ferramenta desligada: é uma chave só.
-- Pré-requisito: 3.0.0_9. Idempotente.
-- COMO USAR: cole o arquivo INTEIRO no SQL Editor e Run.
-- ============================================================

do $$
begin
  if to_regprocedure('public.caixa_minha()') is null then raise exception using message = 'Falta aplicar a db/3.0.0_7_caixa_e_rotina.sql antes desta migração.'; end if;
  if to_regprocedure('public.reporte_suspenso(date)') is null then raise exception using message = 'Falta aplicar a db/2.41.0_reporte_suspenso.sql antes desta migração.'; end if;
end $$;
set check_function_bodies = off;

-- o registro de atos ganha as áreas novas
alter table public.registro_eventos drop constraint if exists registro_eventos_tipo_check;
alter table public.registro_eventos add constraint registro_eventos_tipo_check check (tipo in
  ('acesso', 'sistema', 'fluxo', 'servico', 'perfil', 'revisao', 'conta', 'jornada', 'agente', 'seguranca', 'grupo', 'acompanhamento', 'reuniao', 'ocorrencia'));

-- ============================================================
-- 1. TABELAS
-- ============================================================
create table if not exists public.acomp_ferramentas (
  chave          text primary key check (chave in ('reporte', 'pcm', 'perma', 'recadastro', 'inventario')),
  ativa          boolean not null default false,
  bloqueia       boolean not null default true,       -- passado o prazo, só o formulário abre
  cfg            jsonb not null default '{}'::jsonb,
  atualizada_em  timestamptz not null default now(),
  atualizada_por integer references public.membros(registro) on delete set null
);
insert into public.acomp_ferramentas (chave, ativa, bloqueia, cfg) values
  ('reporte', true, true, '{}'),
  ('pcm', false, true, '{"hora_abre":"08:00","dia_prazo":4,"hora_prazo":"23:59","dias_fecha":9,"minimo":3,"sem_reuniao":"primeira_segunda"}'),
  ('perma', false, true, '{"hora_abre":"08:00","dia_prazo":4,"hora_prazo":"23:59","dias_fecha":16,"minimo":10}'),
  ('recadastro', true, true, '{"periodo_meses":null,"prazo_dias":14,"desde":null}'),
  ('inventario', true, false, '{"periodo_meses":null}')
on conflict (chave) do nothing;
alter table public.acomp_ferramentas add column if not exists emails boolean not null default false;

-- os e-mails de cada ferramenta, escritos por acompanhamento.ts, na função notificar-email
create table if not exists public.acomp_emails (
  id         bigint generated always as identity primary key,
  ferramenta text not null references public.acomp_ferramentas(chave),
  tipo       text not null check (tipo in ('abertura', 'lembrete', 'ultimo_dia', 'atraso', 'prazo', 'resultado')),
  registro   integer not null references public.membros(registro) on delete cascade,
  para_email text not null,
  para_nome  text,
  dados      jsonb not null default '{}'::jsonb,
  teste      boolean not null default false,   -- pedido na gestão, só para quem pediu: sai com a chave desligada
  enviado_em timestamptz,
  tentativas integer not null default 0,
  erro       text,
  criado_em  timestamptz not null default now()
);
create index if not exists acomp_emails_pendentes on public.acomp_emails (criado_em, id) where enviado_em is null;

create table if not exists public.acomp_perguntas (
  ferramenta text not null check (ferramenta in ('pcm', 'perma')),
  chave      text not null,
  ordem      integer not null,
  bloco      text not null default 'geral',    -- na PCM: equipe, gestao ou reuniao
  dimensao   text not null,
  texto      text not null,
  tipo       text not null check (tipo in ('escala', 'aberta')),
  minimo     integer not null default 1,
  maximo     integer not null default 5,
  rotulo_min text,
  rotulo_max text,
  opcional   boolean not null default false,   -- aceita "não sei avaliar" ou "prefiro não responder"
  primary key (ferramenta, chave)
);
-- A PCM é curta: a equipe, a gestão e a última reunião geral. O bloco da
-- gestão só vai a quem tem gestor; o da reunião, a quem esteve nela.
delete from public.acomp_perguntas where ferramenta = 'pcm' and chave not in ('pertencimento', 'acolhimento', 'abertura', 'animo', 'equipe_melhor', 'cuidado', 'orientacao', 'escuta', 'gestao_ajuda', 'reuniao', 'reuniao_tempo', 'reuniao_mudar');
insert into public.acomp_perguntas (ferramenta, chave, ordem, bloco, dimensao, texto, tipo, minimo, maximo, rotulo_min, rotulo_max, opcional) values
  ('pcm', 'pertencimento', 1, 'equipe', 'Pertencimento', 'Sinto que faço parte da equipe', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'acolhimento', 2, 'equipe', 'Acolhimento', 'Recebo respeito e acolhimento', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'abertura', 3, 'equipe', 'Abertura', 'Posso perguntar, errar e discordar sem receio', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'animo', 4, 'equipe', 'Ânimo', 'Sinto ânimo com o que faço aqui', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'equipe_melhor', 5, 'equipe', 'Comentário', 'O que faria você se sentir melhor na equipe?', 'aberta', 0, 0, null, null, true),
  ('pcm', 'cuidado', 6, 'gestao', 'Cuidado', 'Meu gestor se importa comigo como pessoa', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'orientacao', 7, 'gestao', 'Orientação', 'Recebo a orientação de que preciso', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'escuta', 8, 'gestao', 'Escuta', 'Minha opinião é considerada', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'gestao_ajuda', 9, 'gestao', 'Comentário', 'O que ajudaria no seu dia a dia?', 'aberta', 0, 0, null, null, true),
  ('pcm', 'reuniao', 10, 'reuniao', 'Satisfação', 'Satisfação com a reunião', 'escala', 1, 5, 'Péssima', 'Ótima', true),
  ('pcm', 'reuniao_tempo', 11, 'reuniao', 'Proveito', 'O tempo da reunião foi bem usado', 'escala', 1, 5, 'Discordo', 'Concordo', true),
  ('pcm', 'reuniao_mudar', 12, 'reuniao', 'Comentário', 'O que mudar na próxima?', 'aberta', 0, 0, null, null, true)
on conflict (ferramenta, chave) do update set ordem = excluded.ordem, bloco = excluded.bloco, dimensao = excluded.dimensao, texto = excluded.texto, tipo = excluded.tipo, minimo = excluded.minimo, maximo = excluded.maximo, rotulo_min = excluded.rotulo_min, rotulo_max = excluded.rotulo_max, opcional = excluded.opcional;
insert into public.acomp_perguntas (ferramenta, chave, ordem, dimensao, texto, tipo, minimo, maximo, rotulo_min, rotulo_max, opcional) values
  -- PERMA-Profiler. Butler, J., & Kern, M. L. (2016). International Journal of
  -- Wellbeing, 6(3), 1-48. Tradução publicada de H. Nisembaum e J. L. Farrapeira.
  ('perma', 'A1', 1, 'A', 'Em que medida você sente que está progredindo na direção de atingir seus objetivos?', 'escala', 0, 10, 'Nunca', 'Sempre', false),
  ('perma', 'E1', 2, 'E', 'Com que frequência você se envolve no que está fazendo?', 'escala', 0, 10, 'Nunca', 'Sempre', false),
  ('perma', 'P1', 3, 'P', 'Com que frequência você se sente bem?', 'escala', 0, 10, 'Nunca', 'Sempre', true),
  ('perma', 'N1', 4, 'N', 'Com que frequência você se sente ansioso(a)?', 'escala', 0, 10, 'Nunca', 'Sempre', true),
  ('perma', 'A2', 5, 'A', 'Com que frequência você alcança as metas importantes que definiu para si?', 'escala', 0, 10, 'Nunca', 'Sempre', false),
  ('perma', 'H1', 6, 'H', 'Em geral, como você diria que é a sua saúde?', 'escala', 0, 10, 'Péssima', 'Excelente', true),
  ('perma', 'M1', 7, 'M', 'Em geral, até que ponto você leva uma vida com propósito e significado?', 'escala', 0, 10, 'Nada', 'Completamente', false),
  ('perma', 'R1', 8, 'R', 'Até que ponto você recebe ajuda e apoio de outras pessoas quando precisa?', 'escala', 0, 10, 'Nada', 'Completamente', false),
  ('perma', 'M2', 9, 'M', 'Em geral, em que medida você acha que o que faz na sua vida é importante e vale a pena?', 'escala', 0, 10, 'Nada', 'Completamente', false),
  ('perma', 'E2', 10, 'E', 'Em geral, até que ponto você se sente animado(a) e interessado(a) pelas coisas?', 'escala', 0, 10, 'Nada', 'Completamente', false),
  ('perma', 'Lon', 11, 'Lon', 'Quão sozinho(a) você se sente em sua vida diária?', 'escala', 0, 10, 'Nada', 'Completamente', true),
  ('perma', 'H2', 12, 'H', 'Quão satisfeito(a) você está com sua saúde física atual?', 'escala', 0, 10, 'Nada', 'Completamente', true),
  ('perma', 'P2', 13, 'P', 'Em geral, com que frequência você se sente positivo(a)?', 'escala', 0, 10, 'Nunca', 'Sempre', true),
  ('perma', 'N2', 14, 'N', 'Em geral, com que frequência você se sente irritado(a)?', 'escala', 0, 10, 'Nunca', 'Sempre', true),
  ('perma', 'A3', 15, 'A', 'Com que frequência você é capaz de lidar com as suas responsabilidades?', 'escala', 0, 10, 'Nunca', 'Sempre', false),
  ('perma', 'N3', 16, 'N', 'De maneira geral, com que frequência você se sente triste?', 'escala', 0, 10, 'Nunca', 'Sempre', true),
  ('perma', 'E3', 17, 'E', 'Com que frequência o tempo passa muito rápido quando você faz algo de que gosta?', 'escala', 0, 10, 'Nunca', 'Sempre', false),
  ('perma', 'H3', 18, 'H', 'Em comparação com outras pessoas de mesma idade e sexo, como é a sua saúde?', 'escala', 0, 10, 'Péssima', 'Excelente', true),
  ('perma', 'R2', 19, 'R', 'Até que ponto você se sente apreciado(a)?', 'escala', 0, 10, 'Nada', 'Completamente', false),
  ('perma', 'M3', 20, 'M', 'Em geral, até que ponto você sente que tem um senso de direção na sua vida?', 'escala', 0, 10, 'Nada', 'Completamente', false),
  ('perma', 'R3', 21, 'R', 'Quão satisfeito(a) você está com suas relações pessoais?', 'escala', 0, 10, 'Nada', 'Completamente', false),
  ('perma', 'P3', 22, 'P', 'Em geral, em que medida você se sente satisfeito(a)?', 'escala', 0, 10, 'Nada', 'Completamente', true),
  ('perma', 'hap', 23, 'hap', 'Considerando tudo, quão feliz você diria que é?', 'escala', 0, 10, 'Nada', 'Completamente', true)
on conflict (ferramenta, chave) do update set ordem = excluded.ordem, dimensao = excluded.dimensao, texto = excluded.texto, rotulo_min = excluded.rotulo_min, rotulo_max = excluded.rotulo_max, opcional = excluded.opcional;

create table if not exists public.acomp_rodadas (
  id           uuid primary key default gen_random_uuid(),
  ferramenta   text not null check (ferramenta in ('pcm', 'perma')),
  titulo       text not null,
  referencia   date not null,                 -- o mês avaliado, ou o fim do período
  abre_em      timestamptz not null,
  prazo        timestamptz not null,
  fecha_em     timestamptz not null,
  estado       text not null default 'agendada' check (estado in ('agendada', 'aberta', 'encerrada', 'cancelada')),
  minimo       integer not null default 3,    -- respostas para o resultado aparecer
  automatica   boolean not null default false,
  ajustada     boolean not null default false, -- alguém mexeu nas datas: a rotina não mexe mais
  reuniao_id   uuid,
  lembrete_em  timestamptz,
  atraso_em    timestamptz,
  aberta_em    timestamptz,
  encerrada_em timestamptz,
  criada_por   integer references public.membros(registro) on delete set null,
  criada_em    timestamptz not null default now(),
  check (abre_em < prazo and prazo <= fecha_em)
);
create unique index if not exists acomp_rodadas_uma on public.acomp_rodadas (ferramenta, referencia) where estado <> 'cancelada';
create index if not exists acomp_rodadas_andando on public.acomp_rodadas (ferramenta, estado) where estado in ('agendada', 'aberta');

-- quem respondeu. Sem hora: só o dia, e se foi no prazo
create table if not exists public.acomp_envios (
  rodada_id    uuid not null references public.acomp_rodadas(id) on delete cascade,
  registro     integer not null references public.membros(registro) on delete cascade,
  sobre        integer references public.membros(registro) on delete set null,   -- na PCM, o gestor de quem responde
  enviado_em   date,
  atrasado     boolean not null default false,
  lembretes    integer not null default 0,
  lembrete_em  timestamptz,
  primary key (rodada_id, registro)
);
-- o que foi respondido. Sem autor, sem hora e sem ligação com a de cima
create table if not exists public.acomp_respostas (
  id         uuid primary key default gen_random_uuid(),
  rodada_id  uuid not null references public.acomp_rodadas(id) on delete cascade,
  sobre      integer references public.membros(registro) on delete set null,
  respostas  jsonb not null
);
create index if not exists acomp_respostas_de on public.acomp_respostas (rodada_id, sobre);
comment on table public.acomp_respostas is 'Respostas da PCM e da PERMA (3.1.0). Anônimas: não acrescente autor, hora nem gatilho de auditoria.';

-- o prazo ou a dispensa de uma pessoa. O id é o link separado
create table if not exists public.acomp_excecoes (
  id         uuid primary key default gen_random_uuid(),
  ferramenta text not null references public.acomp_ferramentas(chave),
  referencia text not null,          -- a rodada, a semana (AAAA-MM-DD) ou a campanha
  registro   integer not null references public.membros(registro) on delete cascade,
  tipo       text not null check (tipo in ('prazo', 'dispensa')),
  prazo      timestamptz,
  motivo     text,
  criada_por integer references public.membros(registro) on delete set null,
  criada_em  timestamptz not null default now(),
  unique (ferramenta, referencia, registro),
  check (tipo = 'dispensa' or prazo is not null)
);

-- as semanas do reporte com regra própria
create table if not exists public.reporte_semanas (
  semana      date primary key check (extract(isodow from semana) = 1),
  ativa       boolean not null default true,
  abre_em     timestamptz,
  prazo       timestamptz,
  fecha_em    timestamptz,
  motivo      text,
  definida_por integer references public.membros(registro) on delete set null,
  definida_em timestamptz not null default now()
);
alter table public.reporte_config
  add column if not exists dia_abre integer not null default 0 check (dia_abre between 0 and 6),
  add column if not exists hora_abre time not null default '00:00',
  add column if not exists dia_fecha integer check (dia_fecha between 0 and 6),   -- nulo: até o fim da semana
  add column if not exists hora_fecha time;
alter table public.reporte_ciclos
  add column if not exists abre_em timestamptz,
  add column if not exists avisado_em timestamptz,
  add column if not exists lembrete_em timestamptz,
  add column if not exists atraso_em timestamptz;
update public.reporte_ciclos set atraso_em = now() where atraso_em is null and not exists (select 1 from public.migracoes where id = '3.1.0_1_acompanhamento');
-- suspenso sem data de volta é a ferramenta desligada
with c as (update public.reporte_config set suspenso_desde = null where id and suspenso_desde <= (now() at time zone 'America/Sao_Paulo')::date and suspenso_ate is null and not exists (select 1 from public.migracoes where id = '3.1.0_1_acompanhamento') returning id)
update public.acomp_ferramentas set ativa = false where chave = 'reporte' and exists (select 1 from c);
update public.reporte_ciclos set avisado_em = now() where avisado_em is null and not exists (select 1 from public.migracoes where id = '3.1.0_1_acompanhamento');
-- o prazo combinado é sexta, 23h59; estava gravado como sábado
update public.reporte_config set dia_prazo = 4 where id and dia_prazo = 5 and hora_prazo = '23:59' and not exists (select 1 from public.migracoes where id = '3.1.0_1_acompanhamento');

alter table public.recadastro_campanhas
  add column if not exists comeca_em timestamptz,      -- agendada: a rotina ativa
  add column if not exists prazo timestamptz,
  add column if not exists termina_em timestamptz,
  add column if not exists periodica boolean not null default false;
alter table public.recadastro_pendencias add column if not exists desde date;   -- a volta do periódico a que a pendência se refere
insert into public.recadastro_campanhas (id, titulo, ativa, periodica) values ('periodico', 'Recadastro', false, true) on conflict (id) do nothing;

alter table public.patrimonio_campanhas drop constraint if exists patrimonio_campanhas_estado_check;
alter table public.patrimonio_campanhas add constraint patrimonio_campanhas_estado_check check (estado in ('agendada', 'aberta', 'encerrada', 'cancelada'));

do $$ declare t text; begin
  foreach t in array array['acomp_ferramentas', 'acomp_emails', 'acomp_perguntas', 'acomp_rodadas', 'acomp_envios', 'acomp_respostas', 'acomp_excecoes', 'reporte_semanas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ============================================================
-- 2. AS REGRAS COMUNS
-- ============================================================
create or replace function public.acomp_hoje()
returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function public.acomp_ts(p_dia date, p_hora time)
returns timestamptz language sql immutable as $$ select (p_dia + p_hora) at time zone 'America/Sao_Paulo' $$;
create or replace function public.acomp_segunda(p date)
returns date language sql immutable as $$ select date_trunc('week', p)::date $$;
create or replace function public.acomp_dia_util(p date)
returns date language sql immutable as $$ select case when extract(isodow from p) > 5 then p + (8 - extract(isodow from p)::integer) else p end $$;
create or replace function public.acomp_quando(p timestamptz)
returns text language sql stable as $$
  select (array['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'])[extract(dow from p at time zone 'America/Sao_Paulo')::integer + 1]
      || ', ' || public.data_por_extenso(p) || ', ' || to_char(p at time zone 'America/Sao_Paulo', 'HH24"h"MI') $$;

-- O painel é do grupo do Depto. de Pessoal. Papel de admin não basta.
create or replace function public.acomp_gere()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.conta_ativa() and public.ato_humano() and public.esta_no_grupo(public.grupo_pessoal(), public.portal_registro_atual()), false) $$;
create or replace function public.acomp_barrado(p_gere boolean default false)
returns text language plpgsql stable security definer set search_path = public as $$
declare v text := public.acesso_barrado(true);
begin
  if v is not null then return v; end if;
  if public.portal_registro_atual() is null then return 'sem_ficha'; end if;
  if p_gere and not public.acomp_gere() then return 'sem_permissao'; end if;
  return null;
end $$;
create or replace function public.acomp_pessoal()
returns integer[] language sql stable security definer set search_path = public as $$ select public.grupo_ativos(public.grupo_pessoal()) $$;

-- A cadeia de gestores. union, e não union all: um laço na ficha não prende.
create or replace function public.gestores_acima(p_reg integer)
returns setof integer language sql stable security definer set search_path = public as $$
  with recursive c(r) as (select gestor_registro from membros where registro = p_reg union select m.gestor_registro from membros m join c on m.registro = c.r)
  select r from c where r is not null and r <> p_reg $$;
create or replace function public.pessoas_abaixo(p_reg integer)
returns setof integer language sql stable security definer set search_path = public as $$
  with recursive c(r) as (select registro from membros where gestor_registro = p_reg union select m.registro from membros m join c on m.gestor_registro = c.r)
  select r from c where r <> p_reg $$;
create or replace function public.eh_gestor(p_reg integer)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where gestor_registro = p_reg and registro <> p_reg and public.membro_na_equipe(status)) $$;

-- Quem está de férias ou afastado no dia do prazo ganha três dias úteis depois de voltar.
create or replace function public.acomp_prazo_da_ausencia(p_prazo timestamptz, p_reg integer)
returns timestamptz language sql stable security definer set search_path = public as $$
  -- order by e limit, e não max(): sem ausência não há linha, e horas_uteis(null) não termina
  select coalesce((select greatest(p_prazo, public.horas_uteis(a.fim, 72)) from agenda_ausencias a
     where a.registro = p_reg and a.tipo in ('ferias', 'afastamento') and a.inicio <= p_prazo and a.fim >= p_prazo order by a.fim desc limit 1), p_prazo) $$;
create or replace function public.acomp_excecao(p_ferramenta text, p_ref text, p_reg integer)
returns public.acomp_excecoes language sql stable security definer set search_path = public as $$
  select * from acomp_excecoes where ferramenta = p_ferramenta and referencia = p_ref and registro = p_reg $$;
create or replace function public.acomp_prazo_de(p_ferramenta text, p_ref text, p_reg integer, p_prazo timestamptz)
returns timestamptz language sql stable security definer set search_path = public as $$
  select coalesce((select x.prazo from acomp_excecoes x where x.ferramenta = p_ferramenta and x.referencia = p_ref and x.registro = p_reg and x.tipo = 'prazo'), public.acomp_prazo_da_ausencia(p_prazo, p_reg)) $$;
create or replace function public.acomp_dispensado(p_ferramenta text, p_ref text, p_reg integer)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from acomp_excecoes where ferramenta = p_ferramenta and referencia = p_ref and registro = p_reg and tipo = 'dispensa') $$;

create or replace function public.acomp_ferramenta(p_chave text)
returns public.acomp_ferramentas language sql stable security definer set search_path = public as $$ select * from acomp_ferramentas where chave = p_chave $$;
create or replace function public.acomp_nome(p_chave text)
returns text language sql immutable as $$ select case p_chave when 'reporte' then 'Reporte de liderança' when 'pcm' then 'PCM' when 'perma' then 'PERMA' when 'recadastro' then 'Recadastro' when 'inventario' then 'Inventário' end $$;
-- o primeiro dia da semana pedido que venha pelo menos dois dias depois de abrir
create or replace function public.acomp_prazo_semana(p_abre date, p_dia integer, p_hora time)
returns timestamptz language sql immutable as $$
  select public.acomp_ts(d::date, p_hora) from generate_series(p_abre + 2, p_abre + 8, interval '1 day') d where extract(isodow from d)::integer - 1 = p_dia limit 1 $$;

-- ------------------------------------------------------------
-- Os avisos de uma ferramenta: no portal e no aparelho, sempre; por
-- e-mail, só com a chave dela ligada. O tipo ferramenta_* nunca vira o
-- e-mail genérico do sino.
-- ------------------------------------------------------------
create or replace function public.notificacao_canal_email(p_registro integer, p_tipo text)
returns text language sql stable security definer set search_path = public as $$
  select case when p_tipo like 'ferramenta\_%' then 'nunca'
              when public.notificacao_categoria(p_tipo) is null then 'instantaneo'
              else coalesce((select c.email from notificacao_canais c
                              where c.registro = p_registro and c.categoria = public.notificacao_categoria(p_tipo)),
                            'semanal') end $$;

create or replace function public.acomp_email_por(p_ferramenta text, p_tipo text, p_regs integer[], p_dados jsonb, p_teste boolean default false)
returns integer language sql volatile security definer set search_path = public as $$
  with i as (
    insert into acomp_emails (ferramenta, tipo, registro, para_email, para_nome, dados, teste)
    select p_ferramenta, p_tipo, m.registro, coalesce(nullif(btrim(m.email_nro), ''), nullif(btrim(m.email_pessoal), '')), m.nome,
           coalesce(p_dados, '{}'::jsonb) || jsonb_build_object('bloqueia', (select t.bloqueia from acomp_ferramentas t where t.chave = p_ferramenta))
             || case when p_ferramenta = 'reporte' and not p_teste then jsonb_build_object('liderados', (select count(*) from public.reporte_liderados(m.registro))) else '{}'::jsonb end, p_teste
      from membros m where m.registro = any(p_regs) and public.membro_na_equipe(m.status) and coalesce(nullif(btrim(m.email_nro), ''), nullif(btrim(m.email_pessoal), '')) is not null
    returning 1)
  select count(*)::integer from i $$;

create or replace function public.acomp_avisar(p_ferramenta text, p_tipo text, p_regs integer[], p_titulo text, p_corpo text, p_href text, p_dados jsonb default '{}'::jsonb)
returns void language plpgsql volatile security definer set search_path = public as $$
begin
  perform public.notificar(p_regs, 'ferramenta_' || p_ferramenta, p_titulo, p_corpo, p_href);
  if exists (select 1 from acomp_ferramentas where chave = p_ferramenta and ativa and emails) then
    -- como no portal, quem agiu não recebe o próprio aviso
    perform public.acomp_email_por(p_ferramenta, p_tipo, array(select x from unnest(p_regs) x where x is distinct from public.portal_registro_atual()), p_dados || jsonb_build_object('href', p_href)); end if;
end $$;
-- que aviso é, pelo prazo de quem recebe
create or replace function public.acomp_momento(p_prazo timestamptz)
returns text language sql stable as $$
  select case when now() >= p_prazo then 'atraso' when (p_prazo at time zone 'America/Sao_Paulo')::date = public.acomp_hoje() then 'ultimo_dia' else 'lembrete' end $$;

-- o lote da função notificar-email: só de ferramenta com a chave ligada, e os testes
create or replace function public.acomp_emails_lote(p_limite integer default 50)
returns jsonb language sql volatile security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'ferramenta', e.ferramenta, 'tipo', e.tipo, 'para_email', e.para_email, 'para_nome', e.para_nome, 'dados', e.dados, 'teste', e.teste) order by e.criado_em, e.id), '[]'::jsonb)
    from (select x.* from acomp_emails x join acomp_ferramentas t on t.chave = x.ferramenta
           where x.enviado_em is null and x.tentativas < 5 and x.criado_em > now() - interval '2 days' and (x.teste or t.ativa and t.emails)
           order by x.criado_em, x.id limit greatest(1, least(coalesce(p_limite, 50), 200))) e $$;
create or replace function public.acomp_emails_baixa(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare a integer; b integer;
begin
  update acomp_emails set enviado_em = now(), tentativas = tentativas + 1, erro = null where enviado_em is null and id in (select (x #>> '{}')::bigint from jsonb_array_elements(coalesce(p -> 'enviados', '[]'::jsonb)) x);
  get diagnostics a = row_count;
  update acomp_emails e set tentativas = e.tentativas + 1, erro = left(coalesce(x ->> 'erro', 'falha no envio'), 500) from jsonb_array_elements(coalesce(p -> 'falhas', '[]'::jsonb)) x where e.enviado_em is null and e.id = (x ->> 'id')::bigint;
  get diagnostics b = row_count;
  delete from acomp_emails where criado_em < now() - interval '180 days';
  return jsonb_build_object('status', 'ok', 'enviados', a, 'falhas', b);
end $$;
do $$ begin
  if to_regprocedure('public.fila_acordar()') is not null then
    drop trigger if exists fila_acordar_acomp_emails on public.acomp_emails;
    create trigger fila_acordar_acomp_emails after insert on public.acomp_emails for each statement execute function public.fila_acordar(); end if;
end $$;

-- um exemplo de cada e-mail, só para quem pediu
create or replace function public.acomp_email_teste(p_ferramenta text, p_tipo text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_eu integer := public.portal_registro_atual(); v_prazo timestamptz := public.acomp_ts(public.acomp_segunda(public.acomp_hoje()) + 4, '23:59'); n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if coalesce(p_ferramenta, '') not in ('reporte', 'pcm', 'perma', 'recadastro') or coalesce(p_tipo, '') not in ('abertura', 'lembrete', 'ultimo_dia', 'atraso', 'prazo', 'resultado') then return jsonb_build_object('status', 'invalido', 'campo', 'tipo'); end if;
  if (select count(*) from acomp_emails where registro = v_eu and teste and criado_em > now() - interval '10 minutes') >= 12 then return jsonb_build_object('status', 'muitos'); end if;
  n := public.acomp_email_por(p_ferramenta, p_tipo, array[v_eu], jsonb_build_object('prazo', v_prazo, 'fecha_em', v_prazo + interval '9 days', 'href', '#/acompanhamento/' || case when p_ferramenta = 'recadastro' then '' else p_ferramenta end)
    || case p_ferramenta when 'reporte' then jsonb_build_object('semana', public.acomp_segunda(public.acomp_hoje()), 'liderados', 4) when 'pcm' then jsonb_build_object('titulo', public.acomp_titulo('pcm', public.acomp_hoje()), 'perguntas', 12, 'respostas', 5, 'minimo', 3)
         when 'perma' then jsonb_build_object('titulo', public.acomp_titulo('perma', public.acomp_hoje()), 'perguntas', 23, 'respostas', 31, 'minimo', 10) else jsonb_build_object('titulo', 'Recadastro') end, true);
  return jsonb_build_object('status', case when n = 1 then 'ok' else 'sem_email' end);
end $$;

-- ============================================================
-- 3. AS RODADAS DA PCM E DA PERMA
-- ============================================================
create or replace function public.acomp_elegiveis(p_ferramenta text)
returns table (registro integer, sobre integer) language sql stable security definer set search_path = public as $$
  -- toda a equipe responde; na PCM, o bloco da gestão vai a quem tem gestor na equipe
  select m.registro, case when p_ferramenta = 'pcm' then (select g.registro from membros g where g.registro = m.gestor_registro and g.registro <> m.registro and public.membro_na_equipe(g.status)) end
    from membros m where public.membro_na_equipe(m.status) $$;

create or replace function public.acomp_rodada_criar(p_ferramenta text, p_titulo text, p_ref date, p_abre date, p_automatica boolean default false, p_reuniao uuid default null)
returns public.acomp_rodadas language plpgsql volatile security definer set search_path = public as $$
declare f acomp_ferramentas := public.acomp_ferramenta(p_ferramenta); r acomp_rodadas; v_prazo timestamptz;
begin
  v_prazo := public.acomp_prazo_semana(p_abre, coalesce((f.cfg ->> 'dia_prazo')::integer, 4), coalesce(f.cfg ->> 'hora_prazo', '23:59')::time);
  insert into acomp_rodadas (ferramenta, titulo, referencia, abre_em, prazo, fecha_em, minimo, automatica, reuniao_id, criada_por)
  values (p_ferramenta, p_titulo, p_ref, public.acomp_ts(p_abre, coalesce(f.cfg ->> 'hora_abre', '08:00')::time), v_prazo, v_prazo + make_interval(days => coalesce((f.cfg ->> 'dias_fecha')::integer, 9)),
          greatest(coalesce((f.cfg ->> 'minimo')::integer, 3), 3), p_automatica, p_reuniao, public.portal_registro_atual())
  on conflict do nothing returning * into r;
  return r;
end $$;

create or replace function public.acomp_email_dados(r public.acomp_rodadas)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('titulo', r.titulo, 'prazo', r.prazo, 'fecha_em', r.fecha_em, 'minimo', r.minimo, 'perguntas', (select count(*) from acomp_perguntas q where q.ferramenta = r.ferramenta)) $$;
create or replace function public.acomp_abrir_rodada(p_id uuid)
returns public.acomp_rodadas language plpgsql volatile security definer set search_path = public as $$
declare r acomp_rodadas;
begin
  update acomp_rodadas set estado = 'aberta', aberta_em = now(), abre_em = least(abre_em, now()) where id = p_id and estado = 'agendada' returning * into r;
  if r.id is null then return r; end if;
  insert into acomp_envios (rodada_id, registro, sobre) select r.id, e.registro, e.sobre from public.acomp_elegiveis(r.ferramenta) e on conflict do nothing;
  perform public.acomp_avisar(r.ferramenta, 'abertura', array(select v.registro from acomp_envios v where v.rodada_id = r.id and not public.ausencia_em(v.registro, now())),
    public.acomp_nome(r.ferramenta) || ': ' || r.titulo, 'Responda até ' || public.acomp_quando(r.prazo) || '.', '#/acompanhamento/' || r.ferramenta, public.acomp_email_dados(r));
  return r;
end $$;

-- Fechar: as respostas são regravadas fora de ordem, com outro id. Quem
-- olha o banco não liga mais a ordem delas à ordem dos envios.
create or replace function public.acomp_fechar_rodada(p_id uuid)
returns public.acomp_rodadas language plpgsql volatile security definer set search_path = public as $$
declare r acomp_rodadas; v jsonb;
begin
  update acomp_rodadas set estado = 'encerrada', encerrada_em = now(), fecha_em = greatest(least(fecha_em, now()), prazo) where id = p_id and estado = 'aberta' returning * into r;
  if r.id is null then return r; end if;
  select coalesce(jsonb_agg(jsonb_build_object('s', sobre, 'r', respostas) order by random()), '[]'::jsonb) into v from acomp_respostas where rodada_id = r.id;
  delete from acomp_respostas where rodada_id = r.id;
  insert into acomp_respostas (rodada_id, sobre, respostas) select r.id, (x ->> 's')::integer, x -> 'r' from jsonb_array_elements(v) x;
  if r.ferramenta = 'pcm' then
    perform public.acomp_avisar('pcm', 'resultado', array[q.sobre], 'PCM: resultado de ' || r.titulo, 'As respostas da sua equipe estão disponíveis.', '#/acompanhamento/pcm/resultados', jsonb_build_object('titulo', r.titulo, 'respostas', q.n))
      from (select sobre, count(*) as n from acomp_respostas where rodada_id = r.id and sobre is not null group by sobre having count(*) >= r.minimo) q;
  elsif jsonb_array_length(v) >= r.minimo then
    perform public.acomp_avisar('perma', 'resultado', array(select m.registro from membros m where public.membro_na_equipe(m.status)), 'PERMA: resultado de ' || r.titulo, 'O resultado da equipe está disponível.', '#/acompanhamento/perma/resultados', jsonb_build_object('titulo', r.titulo, 'respostas', jsonb_array_length(v)));
  end if;
  return r;
end $$;

create or replace function public.acomp_lembrar(p_rodada uuid, p_so integer[] default null)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare r acomp_rodadas; v integer[]; x integer; z timestamptz;
begin
  select * into r from acomp_rodadas where id = p_rodada and estado = 'aberta';
  if not found then return 0; end if;
  v := array(select e.registro from acomp_envios e where e.rodada_id = r.id and e.enviado_em is null and (p_so is null or e.registro = any(p_so))
              and not public.acomp_dispensado(r.ferramenta, r.id::text, e.registro) and not public.ausencia_em(e.registro, now()));
  foreach x in array v loop
    z := public.acomp_prazo_de(r.ferramenta, r.id::text, x, r.prazo);
    perform public.acomp_avisar(r.ferramenta, public.acomp_momento(z), array[x], public.acomp_nome(r.ferramenta) || ': ' || r.titulo, 'Falta a sua resposta. Prazo: ' || public.acomp_quando(z) || '.', '#/acompanhamento/' || r.ferramenta, public.acomp_email_dados(r) || jsonb_build_object('prazo', z));
  end loop;
  update acomp_envios set lembretes = lembretes + 1, lembrete_em = now() where rodada_id = r.id and registro = any(v);
  return cardinality(v);
end $$;

create or replace function public.acomp_rodadas_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare r acomp_rodadas; a integer := 0; f integer := 0;
begin
  for r in select q.* from acomp_rodadas q join acomp_ferramentas t on t.chave = q.ferramenta and t.ativa where q.estado = 'agendada' and q.abre_em <= now() order by q.abre_em loop
    perform public.acomp_abrir_rodada(r.id); a := a + 1; end loop;
  for r in select * from acomp_rodadas where estado = 'aberta' loop
    -- no dia do prazo, às 8h; e na manhã seguinte
    if r.lembrete_em is null and now() >= public.acomp_ts((r.prazo at time zone 'America/Sao_Paulo')::date, '08:00') and now() < r.prazo then
      update acomp_rodadas set lembrete_em = now() where id = r.id; perform public.acomp_lembrar(r.id);
    elsif r.atraso_em is null and now() >= public.acomp_ts((r.prazo at time zone 'America/Sao_Paulo')::date + 1, '08:00') and now() < r.fecha_em then
      update acomp_rodadas set atraso_em = now() where id = r.id; perform public.acomp_lembrar(r.id);
    end if;
    if now() >= r.fecha_em or (now() >= r.prazo and not exists (select 1 from acomp_envios e where e.rodada_id = r.id and e.enviado_em is null and not public.acomp_dispensado(r.ferramenta, r.id::text, e.registro))) then
      perform public.acomp_fechar_rodada(r.id); f := f + 1; end if;
  end loop;
  return jsonb_build_object('abertas', a, 'fechadas', f);
end $$;

-- ---------- responder ----------
create or replace function public.acomp_situacao(r public.acomp_rodadas, e public.acomp_envios)
returns text language sql stable security definer set search_path = public as $$
  select case when e.enviado_em is not null then case when e.atrasado then 'atrasado' else 'enviado' end
              when public.acomp_dispensado(r.ferramenta, r.id::text, e.registro) then 'dispensado'
              when r.estado = 'agendada' then 'agendada'
              when r.estado <> 'aberta' then 'nao_enviou'
              when public.ausencia_vigente(e.registro) then 'ausente'
              when now() > public.acomp_prazo_de(r.ferramenta, r.id::text, e.registro, r.prazo) then 'vencido'
              else 'pendente' end $$;

-- os blocos da PCM que valem para uma pessoa. A presença só tira o bloco da reunião quando alguém foi registrado nela
create or replace function public.pcm_blocos(r public.acomp_rodadas, p_reg integer, p_sobre integer)
returns text[] language plpgsql stable security definer set search_path = public as $$
begin
  return array['equipe'] || case when p_sobre is not null then array['gestao'] else '{}'::text[] end
    || case when r.reuniao_id is not null and exists (select 1 from reunioes_gerais q where q.id = r.reuniao_id and q.estado = 'realizada')
             and (exists (select 1 from reuniao_presencas k where k.reuniao_id = r.reuniao_id and k.registro = p_reg) or not exists (select 1 from reuniao_presencas k where k.reuniao_id = r.reuniao_id)) then array['reuniao'] else '{}'::text[] end;
end $$;

create or replace function public.acomp_formulario(p_ferramenta text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual(); r acomp_rodadas; e acomp_envios; v_sit text; v_bl text[] := '{geral}'; v_reu jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if coalesce(p_ferramenta, '') not in ('pcm', 'perma') then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select q.* into r from acomp_rodadas q join acomp_envios x on x.rodada_id = q.id and x.registro = v_reg where q.ferramenta = p_ferramenta and q.estado = 'aberta' order by q.abre_em limit 1;
  if not found then
    return jsonb_build_object('status', 'sem_rodada', 'proxima', (select min(abre_em) from acomp_rodadas q join acomp_ferramentas t on t.chave = q.ferramenta and t.ativa where q.ferramenta = p_ferramenta and q.estado = 'agendada')); end if;
  select * into e from acomp_envios where rodada_id = r.id and registro = v_reg;
  v_sit := public.acomp_situacao(r, e);
  if p_ferramenta = 'pcm' then
    v_bl := public.pcm_blocos(r, v_reg, e.sobre);
    if 'reuniao' = any(v_bl) then select jsonb_build_object('titulo', q.titulo, 'data', q.data) into v_reu from reunioes_gerais q where q.id = r.reuniao_id; end if;
  end if;
  return jsonb_build_object('status', 'ok', 'reuniao', v_reu, 'rodada', jsonb_build_object('id', r.id, 'titulo', r.titulo, 'prazo', public.acomp_prazo_de(r.ferramenta, r.id::text, v_reg, r.prazo), 'fecha_em', r.fecha_em, 'minimo', r.minimo),
    'situacao', v_sit, 'sobre', public.pessoa_json(e.sobre),
    'poucos', case when p_ferramenta = 'pcm' then (select count(*) from acomp_envios where rodada_id = r.id and sobre = e.sobre) < r.minimo end,
    'perguntas', case when v_sit in ('pendente', 'vencido', 'ausente') then (select jsonb_agg(to_jsonb(p) - 'ferramenta' order by p.ordem) from acomp_perguntas p where p.ferramenta = p_ferramenta and p.bloco = any(v_bl)) end);
end $$;

-- O perfil da PERMA de uma resposta: média de três itens, com pelo menos dois.
create or replace function public.perma_perfil(p_respostas jsonb)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_object_agg(d.dimensao, d.m) from (
    select p.dimensao, case when count(x.v) >= least(count(*), 2) then round(avg(x.v), 1) end as m
      from acomp_perguntas p left join lateral (select (p_respostas ->> p.chave)::numeric as v where p_respostas ->> p.chave ~ '^\d+$') x on true
     where p.ferramenta = 'perma' and p.dimensao <> 'hap' group by p.dimensao) d $$;

create or replace function public.acomp_responder(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual(); r acomp_rodadas; e acomp_envios; q acomp_perguntas; v text; v_r jsonb := '{}'::jsonb; v_falta text[] := '{}'; v_bl text[] := '{geral}';
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into r from acomp_rodadas where id::text = p ->> 'rodada_id';
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  select * into e from acomp_envios where rodada_id = r.id and registro = v_reg for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if e.enviado_em is not null then return jsonb_build_object('status', 'ja_enviado'); end if;
  if r.estado <> 'aberta' then return jsonb_build_object('status', 'encerrado'); end if;
  if public.acomp_dispensado(r.ferramenta, r.id::text, v_reg) then return jsonb_build_object('status', 'dispensado'); end if;
  if r.ferramenta = 'pcm' then v_bl := public.pcm_blocos(r, v_reg, e.sobre); end if;
  for q in select * from acomp_perguntas where ferramenta = r.ferramenta and bloco = any(v_bl) order by ordem loop
    v := p -> 'respostas' ->> q.chave;
    if q.tipo = 'aberta' then
      if nullif(btrim(coalesce(v, '')), '') is not null then v_r := v_r || jsonb_build_object(q.chave, left(btrim(v), 2000)); end if;
    elsif v ~ '^\d{1,2}$' and v::integer between q.minimo and q.maximo then v_r := v_r || jsonb_build_object(q.chave, v::integer);
    elsif q.opcional and v = 'na' then null;             -- "não sei avaliar": não entra na conta
    else v_falta := v_falta || q.chave; end if;
  end loop;
  if v_falta <> '{}' then return jsonb_build_object('status', 'incompleto', 'faltam', to_jsonb(v_falta)); end if;
  insert into acomp_respostas (rodada_id, sobre, respostas) values (r.id, e.sobre, v_r);
  update acomp_envios set enviado_em = public.acomp_hoje(), atrasado = now() > public.acomp_prazo_de(r.ferramenta, r.id::text, v_reg, r.prazo) where rodada_id = r.id and registro = v_reg returning * into e;
  -- a PERMA devolve o perfil da pessoa agora, e só agora: o banco não sabe mais de quem é
  return jsonb_build_object('status', 'ok', 'atrasado', e.atrasado) || case when r.ferramenta = 'perma' then jsonb_build_object('perfil', public.perma_perfil(v_r)) else '{}'::jsonb end;
end $$;

-- ---------- resultados ----------
-- um bloco da PCM numa rodada: o da gestão é de um gestor; o da equipe e o da reunião, de todos.
-- O recorte por gestor existe só no bloco da gestão: nos outros, a diferença entre o todo e as partes revelaria grupos pequenos
create or replace function public.pcm_bloco(p_bloco text, p_gestor integer, r public.acomp_rodadas, p_tudo boolean)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_n integer; v jsonb;
begin
  -- responde ao bloco quem deu ao menos uma nota nele
  select count(*) into v_n from acomp_respostas y where y.rodada_id = r.id and (p_bloco <> 'gestao' or y.sobre = p_gestor)
     and exists (select 1 from acomp_perguntas p where p.ferramenta = 'pcm' and p.bloco = p_bloco and p.tipo = 'escala' and y.respostas ? p.chave);
  if v_n < r.minimo then return jsonb_build_object('rodada', r.titulo, 'referencia', r.referencia, 'suficiente', false); end if;
  with q as (
    select p.chave, p.ordem, p.dimensao, p.texto, count(x.v) as n, avg(x.v) as m, count(*) filter (where x.v >= 4) as f from acomp_perguntas p
      left join lateral (select (y.respostas ->> p.chave)::numeric as v from acomp_respostas y where y.rodada_id = r.id and (p_bloco <> 'gestao' or y.sobre = p_gestor) and y.respostas ->> p.chave ~ '^\d$') x on true
     where p.ferramenta = 'pcm' and p.bloco = p_bloco and p.tipo = 'escala' group by p.chave, p.ordem, p.dimensao, p.texto)
  select jsonb_build_object('rodada', r.titulo, 'referencia', r.referencia, 'suficiente', true, 'n', v_n, 'media', round(avg(m) filter (where q.n >= r.minimo), 2),
           'favoravel', round(100.0 * sum(f) filter (where q.n >= r.minimo) / nullif(sum(q.n) filter (where q.n >= r.minimo), 0)),
           'perguntas', jsonb_agg(jsonb_build_object('chave', chave, 'nome', dimensao, 'texto', texto, 'media', case when q.n >= r.minimo then round(m, 2) end) order by ordem))
    into v from q;
  -- as respostas abertas chegam embaralhadas, sem nada que as ligue às notas
  if p_tudo then
    v := v || jsonb_build_object('comentarios', coalesce((select jsonb_agg(y.respostas ->> c.chave order by md5(y.id::text || c.chave)) from acomp_respostas y join acomp_perguntas c on c.ferramenta = 'pcm' and c.bloco = p_bloco and c.tipo = 'aberta'
                                                where y.rodada_id = r.id and (p_bloco <> 'gestao' or y.sobre = p_gestor) and y.respostas ? c.chave), '[]'::jsonb),
      'comentario_de', (select c.texto from acomp_perguntas c where c.ferramenta = 'pcm' and c.bloco = p_bloco and c.tipo = 'aberta')); end if;
  return v;
end $$;

-- Gestão: a pessoa vê o próprio resultado; quem está acima, o de todos os
-- gestores abaixo. Equipe e reunião: quem lidera alguém e o Depto. de
-- Pessoal. O que se escreve sobre a equipe, só o Depto. de Pessoal lê. Quem
-- não tem liderados não recebe nenhum resultado.
create or replace function public.pcm_resultados(p_registro integer default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_eu integer := public.portal_registro_atual(); v_ids uuid[]; v_abaixo integer[]; v_lid boolean; v_gere boolean; v_meta jsonb;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_ids := array(select id from acomp_rodadas where ferramenta = 'pcm' and estado = 'encerrada' order by referencia desc limit 12); v_lid := public.eh_gestor(v_eu); v_gere := public.acomp_gere();
  v_abaixo := array(select x from public.pessoas_abaixo(v_eu) x join membros m on m.registro = x where public.membro_na_equipe(m.status) and public.eh_gestor(x));
  -- a marca dos melhores 10% entre os gestores, na última rodada: precisa de cinco com resultado, para não apontar ninguém
  if v_lid then
    select jsonb_build_object('favoravel', round(percentile_cont(0.9) within group (order by (x.j ->> 'favoravel')::numeric)), 'media', round((percentile_cont(0.9) within group (order by (x.j ->> 'media')::numeric))::numeric, 2), 'gestores', count(*)) into v_meta
      from (select public.pcm_bloco('gestao', m.registro, r, false) as j from acomp_rodadas r cross join membros m where r.id = v_ids[1] and public.membro_na_equipe(m.status) and public.eh_gestor(m.registro) offset 0) x where (x.j ->> 'suficiente')::boolean having count(*) >= 5;
  end if;
  if p_registro is not null then
    if p_registro <> v_eu and not p_registro = any(v_abaixo) then return jsonb_build_object('status', 'sem_permissao'); end if;
    return jsonb_build_object('status', 'ok', 'pessoa', public.pessoa_json(p_registro), 'meta', v_meta, 'rodadas', coalesce((select jsonb_agg(public.pcm_bloco('gestao', p_registro, r, true) order by r.referencia desc) from acomp_rodadas r where r.id = any(v_ids)), '[]'::jsonb));
  end if;
  return jsonb_build_object('status', 'ok', 'sou_gestor', v_lid, 'gere', v_gere, 'meta', v_meta,
    'eu', case when v_lid then (select coalesce(jsonb_agg(public.pcm_bloco('gestao', v_eu, r, false) order by r.referencia desc), '[]'::jsonb) from acomp_rodadas r where r.id = any(v_ids)) end,
    'equipe', case when v_lid or v_gere then (select coalesce(jsonb_agg(public.pcm_bloco('equipe', null, r, v_gere) order by r.referencia desc), '[]'::jsonb) from acomp_rodadas r where r.id = any(v_ids)) end,
    'reuniao', case when v_lid or v_gere then (select coalesce(jsonb_agg(public.pcm_bloco('reuniao', null, r, true) || jsonb_build_object('reuniao', (select jsonb_build_object('titulo', q.titulo, 'data', q.data) from reunioes_gerais q where q.id = r.reuniao_id)) order by r.referencia desc), '[]'::jsonb) from acomp_rodadas r where r.id = any(v_ids) and r.reuniao_id is not null) end,
    'gestores', coalesce((select jsonb_agg(jsonb_build_object('pessoa', public.pessoa_json(g), 'liderados', (select count(*) from membros l where l.gestor_registro = g and public.membro_na_equipe(l.status)),
        'rodadas', (select coalesce(jsonb_agg(public.pcm_bloco('gestao', g, r, false) order by r.referencia desc), '[]'::jsonb) from acomp_rodadas r where r.id = any(v_ids))) order by public.membro_nome(g)) from unnest(v_abaixo) g), '[]'::jsonb));
end $$;

create or replace function public.perma_resultados()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado();
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  return jsonb_build_object('status', 'ok', 'rodadas', coalesce((
    select jsonb_agg(jsonb_build_object('titulo', r.titulo, 'referencia', r.referencia, 'suficiente', x.n >= r.minimo, 'n', case when x.n >= r.minimo then x.n end, 'dimensoes', case when x.n >= r.minimo then x.d end) order by r.referencia desc)
      from acomp_rodadas r cross join lateral (
        select (select count(*) from acomp_respostas a where a.rodada_id = r.id) as n,
               (select jsonb_object_agg(k.key, k.m) from (select j.key, case when count(*) >= r.minimo then round(avg(j.value::numeric), 1) end as m
                  from acomp_respostas a cross join lateral jsonb_each_text(public.perma_perfil(a.respostas)) j where a.rodada_id = r.id and j.value is not null group by j.key) k) as d) x
     where r.ferramenta = 'perma' and r.estado = 'encerrada'), '[]'::jsonb));
end $$;

-- ============================================================
-- 4. O REPORTE DE LIDERANÇA
-- ============================================================
-- lidera quem tem pelo menos um liderado na equipe, com ou sem o grupo
create or replace function public.reporte_lideres()
returns setof integer language sql stable security definer set search_path = public as $$
  select m.registro from membros m where public.membro_na_equipe(m.status) and public.eh_gestor(m.registro) $$;
create or replace function public.reporte_sou_lider()
returns boolean language sql stable security definer set search_path = public as $$
  select public.conta_ativa() and exists (select 1 from membros m where m.registro = public.portal_registro_atual() and public.membro_na_equipe(m.status) and public.eh_gestor(m.registro)) $$;

create or replace function public.reporte_suspenso(p_semana date default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select not t.ativa from acomp_ferramentas t where t.chave = 'reporte'), false) or coalesce(
    -- a semana escolhida à mão vale mais do que a suspensão
    (select not s.ativa from reporte_semanas s where s.semana = d.d),
    (select c.suspenso_desde is not null and d.d >= date_trunc('week', c.suspenso_desde)::date and (c.suspenso_ate is null or d.d <= date_trunc('week', c.suspenso_ate)::date) from reporte_config c where c.id), false)
    from (select coalesce(p_semana, public.acomp_segunda(public.acomp_hoje())) as d) d $$;

-- as datas de uma semana: as dela, ou as da configuração
create or replace function public.reporte_datas(p_semana date)
returns table (abre_em timestamptz, prazo timestamptz, fecha_em timestamptz, reuniao_em timestamptz) language sql stable security definer set search_path = public as $$
  select coalesce(s.abre_em, public.acomp_ts(p_semana + c.dia_abre, c.hora_abre)), coalesce(s.prazo, public.acomp_ts(p_semana + c.dia_prazo, c.hora_prazo)),
         coalesce(s.fecha_em, greatest(case when c.dia_fecha is not null then public.acomp_ts(p_semana + c.dia_fecha, coalesce(c.hora_fecha, '23:59')) else public.acomp_ts(p_semana + 7, '00:00') end, coalesce(s.prazo, public.acomp_ts(p_semana + c.dia_prazo, c.hora_prazo)))),
         public.acomp_ts(p_semana + c.dia_reuniao, c.hora_reuniao)
    from reporte_config c left join reporte_semanas s on s.semana = p_semana where c.id $$;

create or replace function public.reporte_ciclo_materializar()
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare d date := public.acomp_segunda(public.acomp_hoje()); v reporte_ciclos; t record; susp boolean := public.reporte_suspenso(d);
begin
  select * into t from public.reporte_datas(d);
  insert into reporte_ciclos (semana, abre_em, prazo, reuniao_em, fecha_em, modelo, fechado) values (d, t.abre_em, t.prazo, t.reuniao_em, t.fecha_em, 'lider', susp) on conflict (semana) do nothing;
  -- um ciclo desta semana criado pela regra antiga e ainda sem reporte vira do modelo novo
  update reporte_ciclos c set modelo = 'lider', abre_em = t.abre_em, prazo = t.prazo, reuniao_em = t.reuniao_em, fecha_em = t.fecha_em
   where c.semana = d and c.modelo = 'frente' and not exists (select 1 from reportes r where r.ciclo_id = c.id);
  select * into v from reporte_ciclos where semana = d;
  if v.modelo = 'lider' and not v.fechado and v.avisado_em is null and now() >= coalesce(v.abre_em, '-infinity') and now() < v.prazo then
    update reporte_ciclos set avisado_em = now() where id = v.id and avisado_em is null;
    if found then perform public.acomp_avisar('reporte', 'abertura', array(select l from public.reporte_lideres() l where not public.ausencia_em(l, now())), 'Reporte de liderança disponível', 'Envie até ' || public.acomp_quando(v.prazo) || '.', '#/acompanhamento/reporte', jsonb_build_object('semana', v.semana, 'prazo', v.prazo, 'fecha_em', v.fecha_em)); end if;
  end if;
  return v.id;
end $$;
revoke execute on function public.reporte_ciclo_materializar() from public, anon, authenticated;

create or replace function public.reporte_fecha_para(c public.reporte_ciclos, p_reg integer)
returns timestamptz language sql stable security definer set search_path = public as $$
  select greatest(c.fecha_em, (select x.prazo from acomp_excecoes x where x.ferramenta = 'reporte' and x.referencia = c.semana::text and x.registro = p_reg and x.tipo = 'prazo')) $$;

create or replace function public.reporte_meu(p_ciclo uuid default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := portal_registro_atual(); c reporte_ciclos; r reportes; v_ent jsonb; v_sai jsonb; v_cid uuid;
begin
  if not reporte_sou_lider() then return jsonb_build_object('status', 'sem_permissao'); end if;
  v_cid := coalesce(p_ciclo, reporte_ciclo_materializar());  -- antes: o ciclo recém-criado não aparece na mesma consulta
  select * into c from reporte_ciclos where id = v_cid;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if c.modelo <> 'lider' then return jsonb_build_object('status', 'modelo_anterior', 'ciclo', to_jsonb(c)); end if;
  select * into r from reportes where ciclo_id = c.id and autor = v_reg and modelo = 'lider';
  if not found then
    -- fora do período não nasce reporte; o link separado abre a semana para uma pessoa
    if public.reporte_fecha_para(c, v_reg) <= now() or now() < c.abre_em then
      return jsonb_build_object('status', 'ok', 'ciclo', to_jsonb(c), 'reporte', null, 'mudancas', null, 'feed', '[]'::jsonb);
    end if;
    insert into reportes (ciclo_id, frente_id, autor, modelo, pessoas, apontamentos)
    select c.id, null, v_reg, 'lider',
           coalesce(jsonb_agg(reporte_pessoa_json(l, 'direto')), '[]'),
           coalesce(jsonb_agg(jsonb_build_object('registro', l, 'entregas', 'SUFICIENTE', 'assiduidade', 'SUFICIENTE', 'sinalizacao', null)), '[]')
      from reporte_liderados(v_reg) l
    on conflict (ciclo_id, autor) where modelo = 'lider' do nothing;
    select * into r from reportes where ciclo_id = c.id and autor = v_reg and modelo = 'lider';
  end if;
  -- a cadeia mudou desde que o reporte foi aberto? (só antes do envio)
  if r.enviado_em is null then
    select coalesce(jsonb_agg(reporte_pessoa_json(l, 'direto')), '[]') into v_ent from reporte_liderados(v_reg) l
     where not exists (select 1 from jsonb_array_elements(r.pessoas) p where (p->>'registro')::integer = l);
    select coalesce(jsonb_agg(p), '[]') into v_sai from jsonb_array_elements(r.pessoas) p
     where p->>'origem' = 'direto' and (p->>'registro')::integer not in (select reporte_liderados(v_reg));
  end if;
  return jsonb_build_object('status', 'ok', 'ciclo', to_jsonb(c) || jsonb_build_object('fecha_em', public.reporte_fecha_para(c, v_reg)),
    'reporte', to_jsonb(r) - 'frente_id',
    'mudancas', case when r.enviado_em is null and (jsonb_array_length(v_ent) > 0 or jsonb_array_length(v_sai) > 0) then jsonb_build_object('entram', v_ent, 'saem', v_sai) end,
    'feed', coalesce((select jsonb_agg(to_jsonb(f)) from feed_itens f where f.reporte_id = r.id), '[]'));
end $$;

create or replace function public.reporte_lider_editavel(p_id uuid, p_versao integer)
returns text language plpgsql volatile security definer set search_path = public as $$
declare r reportes; c reporte_ciclos; v_fora boolean;
begin
  select * into r from reportes where id = p_id for update;
  if not found or r.modelo <> 'lider' or r.autor is distinct from portal_registro_atual() or not reporte_sou_lider() then return 'sem_permissao'; end if;
  select * into c from reporte_ciclos where id = r.ciclo_id;
  v_fora := exists (select 1 from acomp_excecoes x where x.ferramenta = 'reporte' and x.referencia = c.semana::text and x.registro = r.autor and x.tipo = 'prazo' and x.prazo > now());
  if r.enviado_em is not null or (not v_fora and (c.fechado or c.fecha_em <= now())) then return 'encerrado'; end if;
  if p_versao is not null and p_versao is distinct from r.versao then return 'conflito'; end if;
  return 'ok';
end $$;
revoke execute on function public.reporte_lider_editavel(uuid, integer) from public, anon, authenticated;

create or replace function public.reporte_cobranca_estado()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := portal_registro_atual(); c reporte_ciclos; v_cid uuid; v_local timestamp := now() at time zone 'America/Sao_Paulo'; v_aviso timestamptz; v_prazo timestamptz; v_blq boolean;
begin
  if not reporte_sou_lider() then return jsonb_build_object('status', 'nenhuma'); end if;
  v_cid := reporte_ciclo_materializar();
  select * into c from reporte_ciclos where id = v_cid;
  if public.reporte_suspenso(c.semana) then return jsonb_build_object('status', 'nenhuma', 'motivo', 'suspenso', 'ciclo_id', c.id); end if;
  if c.modelo <> 'lider' then return jsonb_build_object('status', 'nenhuma'); end if;
  if exists (select 1 from reporte_cobrancas where ciclo_id = c.id and registro = v_reg)
     or exists (select 1 from reportes where ciclo_id = c.id and autor = v_reg and modelo = 'lider' and enviado_em is not null)
    then return jsonb_build_object('status', 'nenhuma', 'motivo', 'resolvida', 'ciclo_id', c.id); end if;
  if public.acomp_dispensado('reporte', c.semana::text, v_reg) then return jsonb_build_object('status', 'nenhuma', 'motivo', 'dispensa', 'ciclo_id', c.id); end if;
  if ausencia_em(v_reg, c.prazo) then return jsonb_build_object('status', 'nenhuma', 'motivo', 'ausencia', 'ciclo_id', c.id); end if;
  v_prazo := coalesce((select x.prazo from acomp_excecoes x where x.ferramenta = 'reporte' and x.referencia = c.semana::text and x.registro = v_reg and x.tipo = 'prazo'), c.prazo);
  select t.bloqueia into v_blq from acomp_ferramentas t where t.chave = 'reporte';
  -- o aviso abre às 7h do dia do prazo
  v_aviso := greatest(((v_prazo at time zone 'America/Sao_Paulo')::date + time '07:00') at time zone 'America/Sao_Paulo', c.abre_em);
  return jsonb_build_object('status', case when now() >= v_prazo and now() < public.reporte_fecha_para(c, v_reg) then case when coalesce(v_blq, true) then 'obrigatoria' else 'aviso' end
                                            when now() >= v_aviso and now() < v_prazo then 'aviso' else 'nenhuma' end,
    'ciclo_id', c.id, 'prazo', v_prazo, 'fecha_em', c.fecha_em, 'agora', now(), 'local', v_local);
end $$;

create or replace function public.reporte_configurar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_de date := nullif(p ->> 'suspenso_desde', '')::date; v_ate date := nullif(p ->> 'suspenso_ate', '')::date; d date := public.acomp_segunda(public.acomp_hoje()); c reporte_config; t record;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_de is not null and v_ate is not null and v_ate < v_de then return jsonb_build_object('status', 'invalido', 'campo', 'suspenso_ate'); end if;
  select * into c from reporte_config where id;
  if public.acomp_ts(d + coalesce((p ->> 'dia_abre')::integer, c.dia_abre), coalesce(nullif(p ->> 'hora_abre', '')::time, c.hora_abre)) >= public.acomp_ts(d + coalesce((p ->> 'dia_prazo')::integer, c.dia_prazo), coalesce(nullif(p ->> 'hora_prazo', '')::time, c.hora_prazo)) then
    return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
  update reporte_config set
    dia_abre = coalesce((p ->> 'dia_abre')::integer, dia_abre), hora_abre = coalesce(nullif(p ->> 'hora_abre', '')::time, hora_abre),
    dia_prazo = coalesce((p ->> 'dia_prazo')::integer, dia_prazo), hora_prazo = coalesce(nullif(p ->> 'hora_prazo', '')::time, hora_prazo),
    dia_reuniao = coalesce((p ->> 'dia_reuniao')::integer, dia_reuniao), hora_reuniao = coalesce(nullif(p ->> 'hora_reuniao', '')::time, hora_reuniao),
    dia_fecha = case when p ? 'dia_fecha' then nullif(p ->> 'dia_fecha', '')::integer else dia_fecha end, hora_fecha = case when p ? 'hora_fecha' then nullif(p ->> 'hora_fecha', '')::time else hora_fecha end,
    modelo_lider_desde = coalesce(modelo_lider_desde, d),
    suspenso_desde = case when p ? 'suspenso_desde' then date_trunc('week', v_de)::date else suspenso_desde end,
    suspenso_ate = case when p ? 'suspenso_desde' and v_de is null then null when p ? 'suspenso_ate' then date_trunc('week', v_ate)::date else suspenso_ate end
   where id;
  perform public.reporte_semana_ajustar(d);
  perform public.registrar_ato('acompanhamento', 'mudou', 'Reporte de liderança: configuração', null, null, null, p);
  return jsonb_build_object('status', 'ok');
end $$;

-- a semana que já começou acompanha a mudança, menos quem já enviou
create or replace function public.reporte_semana_ajustar(p_semana date)
returns void language plpgsql volatile security definer set search_path = public as $$
declare t record; v_susp boolean := public.reporte_suspenso(p_semana);
begin
  select * into t from public.reporte_datas(p_semana);
  update reporte_ciclos set abre_em = t.abre_em, prazo = t.prazo, fecha_em = t.fecha_em, reuniao_em = t.reuniao_em, fechado = v_susp where semana = p_semana and modelo = 'lider' and t.fecha_em > now();
end $$;

create or replace function public.reporte_semana_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_s date := public.acomp_segunda(nullif(p ->> 'semana', '')::date); v_a timestamptz := nullif(p ->> 'abre_em', '')::timestamptz; v_p timestamptz := nullif(p ->> 'prazo', '')::timestamptz; v_f timestamptz := nullif(p ->> 'fecha_em', '')::timestamptz; t record;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_s is null or v_s < public.acomp_segunda(public.acomp_hoje()) or v_s > public.acomp_hoje() + 400 then return jsonb_build_object('status', 'invalido', 'campo', 'semana'); end if;
  if coalesce((p ->> 'padrao')::boolean, false) then delete from reporte_semanas where semana = v_s;
  else
    select * into t from public.reporte_datas(v_s);
    if coalesce(v_a, t.abre_em) >= coalesce(v_p, t.prazo) then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
    if v_f is not null and v_f < coalesce(v_p, t.prazo) then return jsonb_build_object('status', 'invalido', 'campo', 'fecha_em'); end if;
    if (coalesce(v_a, t.abre_em) at time zone 'America/Sao_Paulo')::date not between v_s - 2 and v_s + 6 or (coalesce(v_p, t.prazo) at time zone 'America/Sao_Paulo')::date not between v_s and v_s + 9 then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
    insert into reporte_semanas (semana, ativa, abre_em, prazo, fecha_em, motivo, definida_por) values (v_s, coalesce((p ->> 'ativa')::boolean, true), v_a, v_p, v_f, nullif(left(btrim(p ->> 'motivo'), 200), ''), public.portal_registro_atual())
    on conflict (semana) do update set ativa = excluded.ativa, abre_em = excluded.abre_em, prazo = excluded.prazo, fecha_em = excluded.fecha_em, motivo = excluded.motivo, definida_por = excluded.definida_por, definida_em = now();
  end if;
  perform public.reporte_semana_ajustar(v_s);
  perform public.registrar_ato('acompanhamento', 'mudou', format('Reporte de liderança, semana de %s: %s', public.data_por_extenso(v_s), case when public.reporte_suspenso(v_s) then 'desligada' else 'ligada' end), null, null, null, p);
  return jsonb_build_object('status', 'ok');
end $$;

create or replace function public.reporte_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c reporte_ciclos; v integer[]; v_id uuid;
begin
  if public.reporte_suspenso() then return jsonb_build_object('suspenso', true); end if;
  -- em dois passos: na mesma consulta, a linha viria como era antes de materializar
  v_id := public.reporte_ciclo_materializar(); select * into c from reporte_ciclos where id = v_id;
  -- aberto no próprio dia do prazo, o aviso de abertura já basta: o segundo espera meio dia
  if c.lembrete_em is null and not c.fechado and now() < c.prazo and now() >= public.acomp_ts((c.prazo at time zone 'America/Sao_Paulo')::date, '08:00') and coalesce(c.avisado_em, '-infinity') < now() - interval '12 hours' then
    update reporte_ciclos set lembrete_em = now() where id = c.id;
    v := public.reporte_pendentes(c.id);
    perform public.acomp_avisar('reporte', 'ultimo_dia', v, 'Reporte de liderança: último dia', 'Envie até ' || public.acomp_quando(c.prazo) || '.', '#/acompanhamento/reporte', jsonb_build_object('semana', c.semana, 'prazo', c.prazo, 'fecha_em', c.fecha_em));
  -- na manhã seguinte ao prazo, enquanto o envio com atraso ainda é aceito
  elsif c.atraso_em is null and not c.fechado and now() >= public.acomp_ts((c.prazo at time zone 'America/Sao_Paulo')::date + 1, '08:00') and now() < c.fecha_em then
    update reporte_ciclos set atraso_em = now() where id = c.id;
    v := array(select x from unnest(public.reporte_pendentes(c.id)) x where public.acomp_prazo_de('reporte', c.semana::text, x, c.prazo) <= now());
    perform public.acomp_avisar('reporte', 'atraso', v, 'Reporte de liderança atrasado', 'O prazo terminou em ' || public.acomp_quando(c.prazo) || '.', '#/acompanhamento/reporte', jsonb_build_object('semana', c.semana, 'prazo', c.prazo, 'fecha_em', c.fecha_em));
  end if;
  return jsonb_build_object('lembrados', coalesce(cardinality(v), 0));
end $$;
create or replace function public.reporte_pendentes(p_ciclo uuid)
returns integer[] language sql stable security definer set search_path = public as $$
  select array(select l from public.reporte_lideres() l join reporte_ciclos c on c.id = p_ciclo
   where not exists (select 1 from reporte_cobrancas b where b.ciclo_id = c.id and b.registro = l) and not exists (select 1 from reportes r where r.ciclo_id = c.id and r.autor = l and r.enviado_em is not null)
     and not public.acomp_dispensado('reporte', c.semana::text, l) and not public.ausencia_em(l, c.prazo)) $$;

-- ============================================================
-- 5. O RECADASTRO
-- ============================================================
-- O que a pessoa deve: a campanha ativa; sem campanha, a volta do
-- periódico (a cada N meses de equipe) que já chegou e não foi cumprida.
create or replace function public.recadastro_devido(p_reg integer)
returns table (campanha text, titulo text, termo text, desde timestamptz, prazo timestamptz, ciclo date) language plpgsql stable security definer set search_path = public as $$
declare f acomp_ferramentas := public.acomp_ferramenta('recadastro'); c recadastro_campanhas; m membros; v_n integer; v_meses integer; v_volta date; v_desde date;
begin
  if not f.ativa or not public.cadastro_elegivel(p_reg) then return; end if;
  select * into c from recadastro_campanhas x where x.id = public.recadastro_campanha_atual();
  if found then campanha := c.id; titulo := c.titulo; termo := c.termo; desde := c.ativada_em; prazo := c.prazo; ciclo := null; return next; return; end if;
  v_n := nullif(f.cfg ->> 'periodo_meses', '')::integer; v_desde := nullif(f.cfg ->> 'desde', '')::date;
  if v_n is null or v_desde is null then return; end if;
  select * into m from membros where registro = p_reg;
  if m.data_ingresso is null then return; end if;
  v_meses := (extract(year from age(public.acomp_hoje(), m.data_ingresso)) * 12 + extract(month from age(public.acomp_hoje(), m.data_ingresso)))::integer;
  if v_meses < v_n then return; end if;
  v_volta := (m.data_ingresso + make_interval(months => v_meses - v_meses % v_n))::date;
  if v_volta < v_desde then return; end if;       -- as voltas de antes de ligar não se cobram
  campanha := 'periodico'; titulo := 'Recadastro'; termo := null; desde := public.acomp_ts(v_volta, '00:00');
  prazo := public.acomp_ts(v_volta + coalesce((f.cfg ->> 'prazo_dias')::integer, 14), '23:59'); ciclo := v_volta; return next;
end $$;

create or replace function public.recadastro_concluir(p_reg integer)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare d record; ok boolean;
begin
  select * into d from public.recadastro_devido(p_reg);
  if not found then return false; end if;
  ok := exists (select 1 from cadastro_confirmacoes where registro = p_reg and confirmado_em >= d.desde) and public.recadastro_termo_ok(p_reg, d.termo);
  insert into recadastro_pendencias (campanha, registro, desde) values (d.campanha, p_reg, d.ciclo) on conflict do nothing;
  -- a volta nova do periódico recomeça a pendência
  update recadastro_pendencias set desde = d.ciclo, dispensa_usada_em = null, concluido_em = null where campanha = d.campanha and registro = p_reg and desde is distinct from d.ciclo;
  update recadastro_pendencias set concluido_em = case when ok then coalesce(concluido_em, clock_timestamp()) end where campanha = d.campanha and registro = p_reg;
  return ok;
end $$;
revoke execute on function public.recadastro_concluir(integer) from public, anon, authenticated;

create or replace function public.recadastro_estado()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); d record; p recadastro_pendencias; u cadastro_confirmacoes; v_pausa boolean; dados_ok boolean; termo jsonb := null; ok boolean; v_prazo timestamptz; v_blq boolean;
begin
  if v_reg is null then return jsonb_build_object('status', 'nenhum'); end if;
  select * into d from public.recadastro_devido(v_reg);
  if not found or public.acomp_dispensado('recadastro', d.campanha, v_reg) then return jsonb_build_object('status', 'nenhum'); end if;
  ok := public.recadastro_concluir(v_reg);
  select * into p from recadastro_pendencias where campanha = d.campanha and registro = v_reg;
  u := public.cadastro_ultima(v_reg);
  dados_ok := u.confirmado_em is not null and u.confirmado_em >= d.desde;
  if d.termo is not null and to_regprocedure('public.termo_estado_de(integer,text)') is not null then
    execute 'select public.termo_estado_de($1, $2)' into termo using v_reg, d.termo;
  end if;
  v_pausa := public.ausencia_vigente(v_reg);
  v_prazo := case when d.prazo is not null then public.acomp_prazo_de('recadastro', d.campanha, v_reg, d.prazo) else (select x.prazo from acomp_excecoes x where x.ferramenta = 'recadastro' and x.referencia = d.campanha and x.registro = v_reg and x.tipo = 'prazo') end;
  select t.bloqueia into v_blq from acomp_ferramentas t where t.chave = 'recadastro';
  return jsonb_build_object(
    'status', case when ok then 'concluido' else 'pendente' end,
    'campanha', d.campanha, 'titulo', d.titulo, 'termo_campanha', d.termo, 'prazo', v_prazo,
    'dados_confirmados_em', case when dados_ok then u.confirmado_em end, 'termo', termo, 'pausado', v_pausa,
    -- com prazo, "agora não" vale até ele; sem prazo, só uma vez, como antes
    'dispensa_disponivel', case when v_prazo is not null then now() < v_prazo else p.dispensa_usada_em is null end,
    'bloqueia', not ok and not v_pausa and coalesce(v_blq, true) and case when v_prazo is not null then now() >= v_prazo else p.dispensa_usada_em is not null end);
end $$;

create or replace function public.recadastro_dispensar()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); d record; n integer;
begin
  if v_reg is null then return jsonb_build_object('status', 'nenhum'); end if;
  select * into d from public.recadastro_devido(v_reg);
  if not found then return jsonb_build_object('status', 'nenhum'); end if;
  insert into recadastro_pendencias (campanha, registro, desde) values (d.campanha, v_reg, d.ciclo) on conflict do nothing;
  update recadastro_pendencias set dispensa_usada_em = now() where campanha = d.campanha and registro = v_reg and (dispensa_usada_em is null or d.prazo is not null);
  get diagnostics n = row_count;
  return jsonb_build_object('status', case when n = 1 then 'ok' else 'ja_usada' end);
end $$;

create or replace function public.recadastro_ligar(p_id text)
returns integer language plpgsql volatile security definer set search_path = public as $$
declare c recadastro_campanhas; regs integer[];
begin
  update recadastro_campanhas set ativa = (id = p_id), ativada_em = case when id = p_id then coalesce(ativada_em, clock_timestamp()) else ativada_em end where ativa or id = p_id;
  select * into c from recadastro_campanhas where id = p_id;
  regs := array(select m.registro from membros m where public.membro_na_equipe(m.status) and not public.ausencia_vigente(m.registro));
  perform public.acomp_avisar('recadastro', 'abertura', regs, c.titulo, case when c.termo is null then 'Confira e atualize seus dados no SOMA.' else 'Confira seus dados e envie o termo de sigilo do LABBIO assinado no gov.br.' end
    || case when c.prazo is not null then ' Prazo: ' || public.acomp_quando(c.prazo) || '.' else '' end, '#/conta/recadastro', jsonb_build_object('titulo', c.titulo, 'prazo', c.prazo));
  return cardinality(regs);
end $$;

create or replace function public.recadastro_campanha_ativar(p_id text, p_titulo text, p_termo text, p_ativa boolean)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if not p_ativa then
    update recadastro_campanhas set ativa = false, comeca_em = null where id = p_id;
    return jsonb_build_object('status', 'ok', 'avisados', 0);
  end if;
  if coalesce(btrim(p_id), '') = '' or btrim(p_id) = 'periodico' or coalesce(btrim(p_titulo), '') = '' then return jsonb_build_object('status', 'invalido'); end if;
  insert into recadastro_campanhas (id, titulo, termo) values (btrim(p_id), btrim(p_titulo), nullif(p_termo, '')) on conflict (id) do update set titulo = excluded.titulo, termo = excluded.termo;
  n := public.recadastro_ligar(btrim(p_id));
  perform public.registrar_ato('acompanhamento', 'abriu', 'Recadastro: ' || btrim(p_titulo));
  return jsonb_build_object('status', 'ok', 'avisados', n);
end $$;

-- criar, agendar ou mudar as datas de uma campanha
create or replace function public.recadastro_campanha_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_id text := nullif(btrim(p ->> 'id'), ''); v_tit text := nullif(btrim(p ->> 'titulo'), ''); v_de timestamptz := nullif(p ->> 'comeca_em', '')::timestamptz; v_pr timestamptz := nullif(p ->> 'prazo', '')::timestamptz; v_fim timestamptz := nullif(p ->> 'termina_em', '')::timestamptz; c recadastro_campanhas; n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_id = 'periodico' then return jsonb_build_object('status', 'invalido'); end if;
  if v_id is not null then select * into c from recadastro_campanhas where id = v_id; if not found then return jsonb_build_object('status', 'nao_encontrado'); end if; end if;
  if coalesce(v_tit, c.titulo) is null then return jsonb_build_object('status', 'invalido', 'campo', 'titulo'); end if;
  if v_pr is not null and v_pr <= coalesce(v_de, c.ativada_em, now()) then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
  if v_fim is not null and v_fim < coalesce(v_pr, v_de, now()) then return jsonb_build_object('status', 'invalido', 'campo', 'termina_em'); end if;
  if c.id is null then
    v_id := to_char(public.acomp_hoje(), 'YYYY-MM-DD') || '-' || left(md5(v_tit || clock_timestamp()::text), 4);
    insert into recadastro_campanhas (id, titulo, termo) values (v_id, left(v_tit, 120), nullif(p ->> 'termo', '')) returning * into c;
  end if;
  update recadastro_campanhas set titulo = coalesce(left(v_tit, 120), titulo), comeca_em = case when ativa then null else v_de end, prazo = v_pr, termina_em = v_fim, termo = case when p ? 'termo' then nullif(p ->> 'termo', '') else termo end where id = c.id returning * into c;
  if not c.ativa and (v_de is null or v_de <= now()) then n := public.recadastro_ligar(c.id); end if;
  perform public.registrar_ato('acompanhamento', 'mudou', 'Recadastro: ' || c.titulo || case when v_de > now() then ', começa ' || public.acomp_quando(v_de) else '' end);
  return jsonb_build_object('status', 'ok', 'id', c.id, 'avisados', n);
end $$;

create or replace function public.recadastro_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c recadastro_campanhas; n integer := 0; r record;
begin
  update recadastro_campanhas set ativa = false where ativa and termina_em <= now();
  if (select ativa from acomp_ferramentas where chave = 'recadastro') then
    for c in select * from recadastro_campanhas where not ativa and comeca_em <= now() and ativada_em is null order by comeca_em limit 1 loop perform public.recadastro_ligar(c.id); n := 1; end loop;
    -- o periódico avisa uma vez, no dia em que a volta chega
    for r in select m.registro, d.* from membros m cross join lateral public.recadastro_devido(m.registro) d where public.membro_na_equipe(m.status) and d.campanha = 'periodico'
              and not exists (select 1 from recadastro_pendencias p where p.campanha = 'periodico' and p.registro = m.registro and p.desde = d.ciclo) loop
      if not public.recadastro_concluir(r.registro) then perform public.acomp_avisar('recadastro', 'abertura', array[r.registro], 'Recadastro', 'Confira e atualize seus dados até ' || public.acomp_quando(r.prazo) || '.', '#/conta/recadastro', jsonb_build_object('titulo', r.titulo, 'prazo', r.prazo)); end if;
      n := n + 1;
    end loop;
  end if;
  return jsonb_build_object('feitos', n);
end $$;

-- ============================================================
-- 6. O INVENTÁRIO
-- ============================================================
-- p: {titulo, inicia_em, termina_em, instrucoes, itens: [{item_id, designado}]}
create or replace function public.patrimonio_campanha_criar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_reg integer := public.portal_registro_atual(); v_id uuid; v_fim date := nullif(p->>'termina_em','')::date; v_ini date := coalesce(nullif(p->>'inicia_em','')::date, public.acomp_hoje()); v_n integer;
begin
  if not public.patrimonio_gestor(v_reg) then return jsonb_build_object('status','sem_permissao'); end if;
  if nullif(btrim(p->>'titulo'),'') is null or v_fim is null or v_fim < public.acomp_hoje() or v_fim < v_ini then return jsonb_build_object('status','invalido'); end if;
  if jsonb_array_length(coalesce(p->'itens','[]'::jsonb)) = 0 then return jsonb_build_object('status','sem_itens'); end if;
  if exists (select 1 from jsonb_to_recordset(p->'itens') x(item_id uuid, designado integer)
       left join public.patrimonio_itens i on i.id = x.item_id
       left join public.membros m on m.registro = x.designado and m.status = 'Ativo'
      where i.id is null or i.estado in ('pendente','recusado','baixado') or m.registro is null) then
    return jsonb_build_object('status','item_ou_membro_invalido'); end if;
  insert into public.patrimonio_campanhas(titulo, inicia_em, termina_em, instrucoes, criada_por, estado)
  values (left(btrim(p->>'titulo'),120), greatest(v_ini, public.acomp_hoje()), v_fim, left(nullif(btrim(p->>'instrucoes'),''),2000), v_reg, case when v_ini > public.acomp_hoje() then 'agendada' else 'aberta' end) returning id into v_id;
  insert into public.patrimonio_campanha_itens(campanha_id, item_id, designado)
  select distinct on (x.item_id) v_id, x.item_id, x.designado from jsonb_to_recordset(p->'itens') x(item_id uuid, designado integer);
  get diagnostics v_n = row_count;
  if v_ini <= public.acomp_hoje() then perform public.patrimonio_campanha_avisar(v_id, null); end if;
  return jsonb_build_object('status','ok','id',v_id,'itens',v_n,'agendada',v_ini > public.acomp_hoje());
end $$;

create or replace function public.inventario_acao(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); c patrimonio_campanhas; v_ac text := p ->> 'acao'; v_de date := nullif(p ->> 'inicia_em', '')::date; v_ate date := nullif(p ->> 'termina_em', '')::date; n integer; v integer[];
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into c from patrimonio_campanhas where id::text = p ->> 'id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if c.estado not in ('agendada', 'aberta') then return jsonb_build_object('status', 'encerrado'); end if;
  case v_ac
    when 'reagendar' then
      if c.estado = 'aberta' then v_de := c.inicia_em; end if;
      v_de := coalesce(v_de, c.inicia_em); v_ate := coalesce(v_ate, c.termina_em);
      if v_ate < v_de or v_ate < public.acomp_hoje() then return jsonb_build_object('status', 'invalido', 'campo', 'termina_em'); end if;
      update patrimonio_campanhas set inicia_em = v_de, termina_em = v_ate, aviso_atraso_em = null where id = c.id;
    when 'encerrar' then
      if c.estado = 'aberta' then update patrimonio_campanhas set estado = 'encerrada', encerrada_em = now(), encerrada_por = public.portal_registro_atual() where id = c.id;
      else update patrimonio_campanhas set estado = 'cancelada', encerrada_em = now(), encerrada_por = public.portal_registro_atual() where id = c.id; end if;
    when 'abrir' then
      update patrimonio_campanhas set estado = 'aberta', inicia_em = public.acomp_hoje() where id = c.id; perform public.patrimonio_campanha_avisar(c.id, null);
    when 'lembrar' then
      v := array(select distinct ci.designado from patrimonio_campanha_itens ci where ci.campanha_id = c.id and ci.situacao is null and ci.designado is not null and (nullif(p ->> 'registro', '') is null or ci.designado = (p ->> 'registro')::integer));
      perform public.notificar(v, 'acomp_prazo', 'Inventário: ' || c.titulo, 'Há bens para conferir até ' || public.data_por_extenso(c.termina_em) || '.', '#/patrimonio/campanhas');
      update patrimonio_campanha_membros set lembretes = lembretes + 1, ultimo_lembrete_em = now() where campanha_id = c.id and registro = any(v); n := cardinality(v);
    else return jsonb_build_object('status', 'invalido', 'campo', 'acao'); end case;
  perform public.registrar_ato('acompanhamento', 'mudou', format('Inventário, %s: %s', c.titulo, case v_ac when 'reagendar' then 'novas datas' when 'encerrar' then 'encerrado' when 'abrir' then 'aberto' else 'lembrete' end));
  return jsonb_build_object('status', 'ok', 'avisados', n);
end $$;

create or replace function public.inventario_rotina()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare c patrimonio_campanhas; n integer := 0; f acomp_ferramentas := public.acomp_ferramenta('inventario'); v_n integer; v_ult date;
begin
  if not f.ativa then return '{}'::jsonb; end if;
  for c in update patrimonio_campanhas set estado = 'aberta' where estado = 'agendada' and inicia_em <= public.acomp_hoje() returning * loop perform public.patrimonio_campanha_avisar(c.id, null); n := n + 1; end loop;
  -- de quanto em quanto tempo: avisa o Pessoal, que escolhe os bens
  v_n := nullif(f.cfg ->> 'periodo_meses', '')::integer;
  if v_n is not null then
    select max(greatest(inicia_em, termina_em)) into v_ult from patrimonio_campanhas where estado <> 'cancelada';
    v_ult := greatest(v_ult, nullif(f.cfg ->> 'desde', '')::date);
    if v_ult is not null and public.acomp_hoje() >= v_ult + make_interval(months => v_n) and coalesce(nullif(f.cfg ->> 'avisado_em', '')::date, '-infinity') < v_ult then
      update acomp_ferramentas set cfg = cfg || jsonb_build_object('avisado_em', public.acomp_hoje()) where chave = 'inventario';
      perform public.notificar(public.acomp_pessoal(), 'pessoal_acompanhamento', 'Inventário: hora de uma nova campanha', 'A última terminou há ' || v_n || case when v_n = 1 then ' mês.' else ' meses.' end, '#/patrimonio/campanhas');
    end if;
  end if;
  return jsonb_build_object('abertas', n);
end $$;

-- os envios de cada semana, para o gráfico de quem vê a semana inteira e do Depto. de Pessoal
create or replace function public.reporte_historico()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.reporte_consolidado_pode() or public.acomp_gere()) then return jsonb_build_object('status', 'sem_permissao'); end if;
  return jsonb_build_object('status', 'ok', 'semanas', coalesce((select jsonb_agg(to_jsonb(x) order by x.semana) from (
    select c.semana, now() <= c.prazo as aberta, count(r.id) as enviados, count(r.id) filter (where not r.atrasado) as no_prazo
      from reporte_ciclos c left join reportes r on r.ciclo_id = c.id and r.modelo = 'lider' and r.enviado_em is not null
     where now() >= c.abre_em and not public.reporte_suspenso(c.semana) group by c.id, c.semana, c.prazo order by c.semana desc limit 12) x), '[]'::jsonb));
end $$;

-- ============================================================
-- 7. O PAINEL DO DEPTO. DE PESSOAL
-- ============================================================
create or replace function public.acomp_rodada_json(r public.acomp_rodadas)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(r) - 'criada_por' || jsonb_build_object('total', count(e.registro), 'enviados', count(e.enviado_em), 'atrasados', count(*) filter (where e.atrasado),
           'dispensados', count(*) filter (where e.enviado_em is null and public.acomp_dispensado(r.ferramenta, r.id::text, e.registro)))
    from (select 1) z left join acomp_envios e on e.rodada_id = r.id $$;
create or replace function public.acomp_excecao_json(p_ferramenta text, p_ref text, p_reg integer)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', x.id, 'tipo', x.tipo, 'prazo', x.prazo, 'motivo', x.motivo) from acomp_excecoes x where x.ferramenta = p_ferramenta and x.referencia = p_ref and x.registro = p_reg $$;

create or replace function public.acomp_painel(p_ferramenta text, p_ref text default null)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); f acomp_ferramentas; r acomp_rodadas; c reporte_ciclos; rc recadastro_campanhas; v_seg date := public.acomp_segunda(public.acomp_hoje()); v jsonb; v_ref text;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  f := public.acomp_ferramenta(p_ferramenta);
  if f.chave is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v := jsonb_build_object('status', 'ok', 'ferramenta', jsonb_build_object('chave', f.chave, 'nome', public.acomp_nome(f.chave), 'ativa', f.ativa, 'bloqueia', f.bloqueia, 'cfg', f.cfg, 'emails', f.emails, 'atualizada_em', f.atualizada_em, 'atualizada_por', public.membro_nome(f.atualizada_por)),
    'emails', (select jsonb_build_object('enviados', count(*) filter (where e.enviado_em is not null), 'falhas', count(*) filter (where e.enviado_em is null and e.tentativas >= 5), 'ultimo', max(e.enviado_em)) from acomp_emails e where e.ferramenta = f.chave and not e.teste and e.criado_em > now() - interval '30 days'));
  if p_ferramenta in ('pcm', 'perma') then
    select * into r from acomp_rodadas where ferramenta = p_ferramenta and (id::text = p_ref or (p_ref is null and estado in ('aberta', 'encerrada'))) order by estado = 'aberta' desc, referencia desc limit 1;
    v := v || jsonb_build_object('rodada', case when r.id is not null then public.acomp_rodada_json(r) end,
      'pessoas', case when r.id is not null then coalesce((select jsonb_agg(public.pessoa_json(e.registro) || jsonb_build_object('situacao', public.acomp_situacao(r, e), 'enviado_em', e.enviado_em, 'prazo', public.acomp_prazo_de(r.ferramenta, r.id::text, e.registro, r.prazo),
          'lembretes', e.lembretes, 'lembrete_em', e.lembrete_em, 'excecao', public.acomp_excecao_json(r.ferramenta, r.id::text, e.registro)) order by public.membro_nome(e.registro)) from acomp_envios e where e.rodada_id = r.id), '[]'::jsonb) end,
      'agendadas', coalesce((select jsonb_agg(public.acomp_rodada_json(x) order by x.abre_em) from acomp_rodadas x where x.ferramenta = p_ferramenta and x.estado = 'agendada'), '[]'::jsonb),
      'passadas', coalesce((select jsonb_agg(public.acomp_rodada_json(x) order by x.referencia desc) from (select * from acomp_rodadas y where y.ferramenta = p_ferramenta and y.estado in ('encerrada', 'cancelada') order by y.referencia desc limit 24) x), '[]'::jsonb));
  elsif p_ferramenta = 'reporte' then
    perform public.reporte_ciclo_materializar();
    select * into c from reporte_ciclos where semana = coalesce(public.acomp_segunda(p_ref::date), v_seg);
    v := v || jsonb_build_object('config', (select to_jsonb(x) - 'id' from reporte_config x where x.id), 'semana', c.semana, 'ciclo', to_jsonb(c), 'suspensa', public.reporte_suspenso(c.semana),
      'pessoas', case when c.id is not null then coalesce((select jsonb_agg(public.pessoa_json(l) || jsonb_build_object('liderados', (select count(*) from public.reporte_liderados(l)),
          'situacao', case when q.enviado_em is not null then case when q.atrasado then 'atrasado' else 'enviado' end when b.como = 'ausente' then 'ausente' when public.acomp_dispensado('reporte', c.semana::text, l) then 'dispensado'
                           when public.ausencia_em(l, c.prazo) then 'ausente' when now() >= coalesce(public.reporte_fecha_para(c, l), c.prazo) then 'nao_enviou' when now() < c.abre_em then 'agendada'
                           when now() >= coalesce((public.acomp_excecao('reporte', c.semana::text, l)).prazo, c.prazo) then 'vencido' else 'pendente' end,
          'enviado_em', q.enviado_em, 'prazo', coalesce((public.acomp_excecao('reporte', c.semana::text, l)).prazo, c.prazo), 'excecao', public.acomp_excecao_json('reporte', c.semana::text, l)) order by public.membro_nome(l))
          from (select l from public.reporte_lideres() l union select r2.autor from reportes r2 where r2.ciclo_id = c.id and r2.enviado_em is not null) ls(l)
          left join reportes q on q.ciclo_id = c.id and q.autor = l and q.modelo = 'lider' left join reporte_cobrancas b on b.ciclo_id = c.id and b.registro = l), '[]'::jsonb) end,
      'semanas', (select jsonb_agg(jsonb_build_object('semana', d.d, 'ativa', not public.reporte_suspenso(d.d), 'propria', s.semana is not null, 'motivo', s.motivo, 'abre_em', coalesce(k.abre_em, t.abre_em), 'prazo', coalesce(k.prazo, t.prazo), 'fecha_em', coalesce(k.fecha_em, t.fecha_em),
           'enviados', case when k.id is not null then (select count(*) from reportes y where y.ciclo_id = k.id and y.enviado_em is not null) end) order by d.d)
         from (select (v_seg + 7 * g)::date as d from generate_series(-8, 12) g) d cross join lateral public.reporte_datas(d.d) t left join reporte_semanas s on s.semana = d.d left join reporte_ciclos k on k.semana = d.d where d.d >= v_seg or k.id is not null));
  elsif p_ferramenta = 'recadastro' then
    select * into rc from recadastro_campanhas x where x.id = coalesce(p_ref, public.recadastro_campanha_atual(), 'periodico');
    v_ref := rc.id;
    v := v || jsonb_build_object('campanha', to_jsonb(rc),
      'campanhas', coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object('concluidos', (select count(*) from recadastro_pendencias p where p.campanha = x.id and p.concluido_em is not null)) order by coalesce(x.ativada_em, x.comeca_em, x.criada_em) desc) from recadastro_campanhas x where not x.periodica), '[]'::jsonb),
      'pessoas', coalesce((select jsonb_agg(public.pessoa_json(m.registro) || jsonb_build_object('confirmado_em', (public.cadastro_ultima(m.registro)).confirmado_em, 'ingresso', m.data_ingresso, 'prazo', case when d.campanha is not null then public.acomp_prazo_de('recadastro', d.campanha, m.registro, d.prazo) end,
          'situacao', case when d.campanha is null then 'em_dia' when p.concluido_em is not null and p.desde is not distinct from d.ciclo then 'enviado' when public.acomp_dispensado('recadastro', d.campanha, m.registro) then 'dispensado' when public.ausencia_vigente(m.registro) then 'ausente'
                           when now() > public.acomp_prazo_de('recadastro', d.campanha, m.registro, d.prazo) then 'vencido' else 'pendente' end,
          'excecao', public.acomp_excecao_json('recadastro', v_ref, m.registro)) order by m.nome)
          from membros m left join lateral public.recadastro_devido(m.registro) d on true left join recadastro_pendencias p on p.campanha = d.campanha and p.registro = m.registro where public.membro_na_equipe(m.status)), '[]'::jsonb),
      'termos', case when to_regclass('public.termo_campanhas') is not null then (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'titulo', to_jsonb(t) ->> 'titulo')), '[]'::jsonb) from termo_campanhas t) end);
  else
    v := v || jsonb_build_object('campanhas', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'titulo', q.titulo, 'estado', q.estado, 'inicia_em', q.inicia_em, 'termina_em', q.termina_em, 'criada_por', public.membro_nome(q.criada_por),
        'total', (select count(*) from patrimonio_campanha_itens i where i.campanha_id = q.id), 'conferidos', (select count(*) from patrimonio_campanha_itens i where i.campanha_id = q.id and i.situacao is not null),
        'pessoas', coalesce((select jsonb_agg(public.pessoa_json(z.designado) || jsonb_build_object('total', z.t, 'conferidos', z.c, 'lembrete_em', (select ultimo_lembrete_em from patrimonio_campanha_membros mm where mm.campanha_id = q.id and mm.registro = z.designado),
            'situacao', case when z.c = z.t then 'enviado' when q.estado = 'agendada' then 'agendada' when q.estado = 'aberta' and q.termina_em < public.acomp_hoje() then 'vencido' when q.estado = 'aberta' then 'pendente' else 'nao_enviou' end) order by public.membro_nome(z.designado))
            from (select designado, count(*) as t, count(situacao) as c from patrimonio_campanha_itens where campanha_id = q.id and designado is not null group by designado) z), '[]'::jsonb)) order by q.estado = 'aberta' desc, q.inicia_em desc)
      from (select * from patrimonio_campanhas order by estado in ('aberta', 'agendada') desc, criada_em desc limit 20) q), '[]'::jsonb));
  end if;
  return v;
end $$;

create or replace function public.acomp_configurar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); f acomp_ferramentas; v_cfg jsonb; v jsonb := coalesce(p -> 'cfg', '{}'::jsonb); n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into f from acomp_ferramentas where chave = p ->> 'ferramenta' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  v_cfg := f.cfg;
  -- os e-mails só ligam com a ferramenta ativa, e desligam junto com ela
  if (p ->> 'emails')::boolean and (f.chave = 'inventario' or not coalesce((p ->> 'ativa')::boolean, f.ativa)) then return jsonb_build_object('status', 'inativa'); end if;
  if f.chave in ('pcm', 'perma') then
    if v ? 'hora_abre' then if v ->> 'hora_abre' !~ '^([01]\d|2[0-3]):[0-5]\d$' then return jsonb_build_object('status', 'invalido', 'campo', 'hora_abre'); end if; v_cfg := v_cfg || jsonb_build_object('hora_abre', v ->> 'hora_abre'); end if;
    if v ? 'hora_prazo' then if v ->> 'hora_prazo' !~ '^([01]\d|2[0-3]):[0-5]\d$' then return jsonb_build_object('status', 'invalido', 'campo', 'hora_prazo'); end if; v_cfg := v_cfg || jsonb_build_object('hora_prazo', v ->> 'hora_prazo'); end if;
    if v ? 'dia_prazo' then if (v ->> 'dia_prazo')::integer not between 0 and 6 then return jsonb_build_object('status', 'invalido', 'campo', 'dia_prazo'); end if; v_cfg := v_cfg || jsonb_build_object('dia_prazo', (v ->> 'dia_prazo')::integer); end if;
    if v ? 'dias_fecha' then if (v ->> 'dias_fecha')::integer not between 0 and 60 then return jsonb_build_object('status', 'invalido', 'campo', 'dias_fecha'); end if; v_cfg := v_cfg || jsonb_build_object('dias_fecha', (v ->> 'dias_fecha')::integer); end if;
    -- o mínimo protege quem responde: não desce de 3 na PCM nem de 10 na PERMA
    if v ? 'minimo' then n := (v ->> 'minimo')::integer; if n < (case f.chave when 'pcm' then 3 else 10 end) or n > 50 then return jsonb_build_object('status', 'invalido', 'campo', 'minimo'); end if; v_cfg := v_cfg || jsonb_build_object('minimo', n); end if;
    if f.chave = 'pcm' and v ? 'sem_reuniao' then if v ->> 'sem_reuniao' not in ('primeira_segunda', 'pular') then return jsonb_build_object('status', 'invalido', 'campo', 'sem_reuniao'); end if; v_cfg := v_cfg || jsonb_build_object('sem_reuniao', v ->> 'sem_reuniao'); end if;
  elsif f.chave in ('recadastro', 'inventario') then
    if v ? 'periodo_meses' then
      n := nullif(v ->> 'periodo_meses', '')::integer; if n is not null and n not between 1 and 60 then return jsonb_build_object('status', 'invalido', 'campo', 'periodo_meses'); end if;
      -- "desde": o dia em que a repetição começou a valer
      v_cfg := v_cfg || jsonb_build_object('periodo_meses', n, 'desde', case when n is null then null when f.cfg ->> 'periodo_meses' is null then public.acomp_hoje()::text else coalesce(f.cfg ->> 'desde', public.acomp_hoje()::text) end); end if;
    if f.chave = 'recadastro' and v ? 'prazo_dias' then n := (v ->> 'prazo_dias')::integer; if n is null or n not between 1 and 90 then return jsonb_build_object('status', 'invalido', 'campo', 'prazo_dias'); end if; v_cfg := v_cfg || jsonb_build_object('prazo_dias', n); end if;
  end if;
  update acomp_ferramentas set cfg = v_cfg, ativa = coalesce((p ->> 'ativa')::boolean, ativa), bloqueia = coalesce((p ->> 'bloqueia')::boolean, bloqueia),
    emails = coalesce((p ->> 'ativa')::boolean, ativa) and coalesce((p ->> 'emails')::boolean, emails), atualizada_em = now(), atualizada_por = public.portal_registro_atual() where chave = f.chave;
  -- o que estava na fila não sai depois, quando a chave voltar
  delete from acomp_emails e using acomp_ferramentas t where e.ferramenta = f.chave and t.chave = f.chave and not t.emails and e.enviado_em is null and not e.teste;
  if p ? 'emails' and (p ->> 'emails')::boolean is distinct from f.emails then
    perform public.registrar_ato('acompanhamento', case when (p ->> 'emails')::boolean then 'ligou' else 'desligou' end, public.acomp_nome(f.chave) || case when (p ->> 'emails')::boolean then ': e-mails ligados' else ': e-mails desligados' end, null, null, null, '{}'::jsonb);
    if p - 'ferramenta' - 'emails' = '{}'::jsonb then return jsonb_build_object('status', 'ok'); end if;
  end if;
  if f.chave = 'reporte' then perform public.reporte_semana_ajustar(public.acomp_segunda(public.acomp_hoje())); end if;
  perform public.registrar_ato('acompanhamento', case when (p ->> 'ativa')::boolean is distinct from f.ativa and p ? 'ativa' then case when (p ->> 'ativa')::boolean then 'ligou' else 'desligou' end else 'mudou' end,
    public.acomp_nome(f.chave) || case when p ? 'ativa' and (p ->> 'ativa')::boolean <> f.ativa then case when (p ->> 'ativa')::boolean then ': ligada' else ': desligada' end else ': configuração' end, null, null, null, p - 'ferramenta');
  return jsonb_build_object('status', 'ok');
end $$;

-- agendar uma rodada, ou mudar as datas dela
create or replace function public.acomp_rodada_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); r acomp_rodadas; v_f text := p ->> 'ferramenta'; v_abre timestamptz := nullif(p ->> 'abre_em', '')::timestamptz; v_prazo timestamptz := nullif(p ->> 'prazo', '')::timestamptz; v_fecha timestamptz := nullif(p ->> 'fecha_em', '')::timestamptz; v_ref date := nullif(p ->> 'referencia', '')::date; v_tit text := nullif(left(btrim(p ->> 'titulo'), 80), ''); f acomp_ferramentas;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if nullif(p ->> 'id', '') is not null then
    select * into r from acomp_rodadas where id::text = p ->> 'id' for update;
    if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
    if r.estado not in ('agendada', 'aberta') then return jsonb_build_object('status', 'encerrado'); end if;
    if r.estado = 'aberta' then v_abre := r.abre_em; end if;
    v_abre := coalesce(v_abre, r.abre_em); v_prazo := coalesce(v_prazo, r.prazo); v_fecha := greatest(coalesce(v_fecha, r.fecha_em), v_prazo);
    if v_abre >= v_prazo or v_prazo < now() then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
    update acomp_rodadas set titulo = coalesce(v_tit, titulo), abre_em = v_abre, prazo = v_prazo, fecha_em = v_fecha, ajustada = true, lembrete_em = null, atraso_em = null where id = r.id returning * into r;
  else
    if coalesce(v_f, '') not in ('pcm', 'perma') then return jsonb_build_object('status', 'invalido', 'campo', 'ferramenta'); end if;
    f := public.acomp_ferramenta(v_f);
    -- na PERMA, basta o fim do período: abre no dia útil seguinte
    if v_abre is null and v_ref is not null then v_abre := public.acomp_ts(public.acomp_dia_util(v_ref + 1), coalesce(f.cfg ->> 'hora_abre', '08:00')::time); end if;
    if v_abre is null then return jsonb_build_object('status', 'invalido', 'campo', 'abre_em'); end if;
    v_prazo := coalesce(v_prazo, public.acomp_prazo_semana((v_abre at time zone 'America/Sao_Paulo')::date, coalesce((f.cfg ->> 'dia_prazo')::integer, 4), coalesce(f.cfg ->> 'hora_prazo', '23:59')::time));
    v_fecha := greatest(coalesce(v_fecha, v_prazo + make_interval(days => coalesce((f.cfg ->> 'dias_fecha')::integer, 9))), v_prazo);
    if v_abre >= v_prazo or v_prazo < now() then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
    v_ref := coalesce(v_ref, (v_abre at time zone 'America/Sao_Paulo')::date);
    if v_f = 'pcm' then v_ref := date_trunc('month', v_ref)::date; end if;
    if exists (select 1 from acomp_rodadas where ferramenta = v_f and referencia = v_ref and estado <> 'cancelada') then return jsonb_build_object('status', 'duplicado', 'campo', 'referencia'); end if;
    insert into acomp_rodadas (ferramenta, titulo, referencia, abre_em, prazo, fecha_em, minimo, ajustada, criada_por)
    values (v_f, coalesce(v_tit, public.acomp_titulo(v_f, v_ref)), v_ref, v_abre, v_prazo, v_fecha, coalesce((f.cfg ->> 'minimo')::integer, 3), true, public.portal_registro_atual()) returning * into r;
  end if;
  if r.estado = 'agendada' and r.abre_em <= now() and (select ativa from acomp_ferramentas where chave = r.ferramenta) then perform public.acomp_abrir_rodada(r.id); end if;
  perform public.registrar_ato('acompanhamento', 'mudou', format('%s, %s: abre %s, prazo %s', public.acomp_nome(r.ferramenta), r.titulo, public.acomp_quando(r.abre_em), public.acomp_quando(r.prazo)));
  return jsonb_build_object('status', 'ok', 'id', r.id);
end $$;
create or replace function public.acomp_titulo(p_ferramenta text, p_ref date)
returns text language sql immutable as $$
  select case when p_ferramenta = 'perma' then extract(year from p_ref)::text || '/' || case when extract(month from p_ref) <= 7 then '1' else '2' end
              else initcap((array['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'])[extract(month from p_ref)::integer]) || ' de ' || extract(year from p_ref)::text end $$;

create or replace function public.acomp_rodada_acao(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); r acomp_rodadas; v_ac text := p ->> 'acao'; n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into r from acomp_rodadas where id::text = p ->> 'id' for update;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if v_ac = 'abrir' and r.estado = 'agendada' then
    if r.prazo <= now() then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
    perform public.acomp_abrir_rodada(r.id);
  elsif v_ac = 'encerrar' and r.estado = 'aberta' then perform public.acomp_fechar_rodada(r.id);
  elsif v_ac = 'cancelar' and r.estado in ('agendada', 'aberta') then
    -- cancelar apaga o que já foi respondido: metade de uma rodada não é resultado
    delete from acomp_respostas where rodada_id = r.id; update acomp_rodadas set estado = 'cancelada', encerrada_em = now() where id = r.id;
  elsif v_ac = 'lembrar' and r.estado = 'aberta' then n := public.acomp_lembrar(r.id, case when nullif(p ->> 'registro', '') is not null then array[(p ->> 'registro')::integer] end);
  else return jsonb_build_object('status', 'encerrado'); end if;
  if v_ac <> 'lembrar' then perform public.registrar_ato('acompanhamento', case v_ac when 'abrir' then 'abriu' when 'encerrar' then 'encerrou' else 'cancelou' end, public.acomp_nome(r.ferramenta) || ', ' || r.titulo); end if;
  return jsonb_build_object('status', 'ok', 'avisados', n);
end $$;

-- prazo próprio, dispensa e link separado
create or replace function public.acomp_excecao_salvar(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v_f text := p ->> 'ferramenta'; v_ref text := p ->> 'referencia'; v_regs integer[] := public.lista_int(p -> 'registros'); v_tipo text := coalesce(nullif(p ->> 'tipo', ''), 'prazo'); v_prazo timestamptz := nullif(p ->> 'prazo', '')::timestamptz; r acomp_rodadas; v_reg integer; v_id uuid; v jsonb := '[]'::jsonb; v_nome text; v_avisar boolean := coalesce((p ->> 'avisar')::boolean, true);
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if v_f not in ('reporte', 'pcm', 'perma', 'recadastro') or v_tipo not in ('prazo', 'dispensa') then return jsonb_build_object('status', 'invalido', 'campo', 'ferramenta'); end if;
  v_regs := array(select registro from membros where registro = any(v_regs) and public.membro_na_equipe(status));
  if v_regs = '{}' then return jsonb_build_object('status', 'invalido', 'campo', 'registros'); end if;
  if v_tipo = 'prazo' and (v_prazo is null or v_prazo <= now() or v_prazo > now() + interval '120 days') then return jsonb_build_object('status', 'invalido', 'campo', 'prazo'); end if;
  if v_f in ('pcm', 'perma') then
    select * into r from acomp_rodadas where id::text = v_ref for update;
    -- depois de encerrada, uma resposta a mais mostraria de quem ela é
    if r.id is null or r.estado not in ('agendada', 'aberta') then return jsonb_build_object('status', 'encerrado'); end if;
    v_nome := public.acomp_nome(v_f) || ': ' || r.titulo;
    if r.estado = 'aberta' then
      insert into acomp_envios (rodada_id, registro, sobre) select r.id, e.registro, e.sobre from public.acomp_elegiveis(v_f) e where e.registro = any(v_regs) on conflict do nothing;
      if v_tipo = 'prazo' and v_prazo > r.fecha_em then update acomp_rodadas set fecha_em = v_prazo where id = r.id; end if;
    end if;
  elsif v_f = 'reporte' then
    v_ref := public.acomp_segunda(v_ref::date)::text; v_nome := 'Reporte de liderança';
    if not exists (select 1 from reporte_ciclos where semana = v_ref::date) then
      if v_ref::date < public.acomp_hoje() - 6 then return jsonb_build_object('status', 'nao_encontrado'); end if; end if;
  else
    if not exists (select 1 from recadastro_campanhas where id = v_ref) then return jsonb_build_object('status', 'nao_encontrado'); end if;
    v_nome := (select titulo from recadastro_campanhas where id = v_ref);
  end if;
  foreach v_reg in array v_regs loop
    insert into acomp_excecoes (ferramenta, referencia, registro, tipo, prazo, motivo, criada_por) values (v_f, v_ref, v_reg, v_tipo, case when v_tipo = 'prazo' then v_prazo end, nullif(left(btrim(p ->> 'motivo'), 300), ''), public.portal_registro_atual())
    on conflict (ferramenta, referencia, registro) do update set tipo = excluded.tipo, prazo = excluded.prazo, motivo = excluded.motivo, criada_por = excluded.criada_por, criada_em = now() returning id into v_id;
    v := v || jsonb_build_object('registro', v_reg, 'nome', public.membro_nome(v_reg), 'id', v_id, 'href', '#/acompanhamento/link/' || v_id);
    if v_avisar and v_tipo = 'prazo' then perform public.acomp_avisar(v_f, 'prazo', array[v_reg], v_nome, 'Seu prazo é ' || public.acomp_quando(v_prazo) || '.', '#/acompanhamento/link/' || v_id,
      case v_f when 'reporte' then jsonb_build_object('semana', v_ref) when 'recadastro' then jsonb_build_object('titulo', v_nome) else public.acomp_email_dados(r) end || jsonb_build_object('prazo', v_prazo)); end if;
    perform public.registrar_ato('acompanhamento', case v_tipo when 'prazo' then 'prorrogou' else 'dispensou' end, format('%s, %s: %s', public.membro_nome(v_reg), v_nome, case v_tipo when 'prazo' then 'prazo ' || public.acomp_quando(v_prazo) else 'dispensa' end), v_reg);
  end loop;
  return jsonb_build_object('status', 'ok', 'links', v);
end $$;
create or replace function public.acomp_excecao_excluir(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); x acomp_excecoes;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  delete from acomp_excecoes where id = p_id returning * into x;
  if x.id is null then return jsonb_build_object('status', 'nao_encontrado'); end if;
  perform public.registrar_ato('acompanhamento', 'mudou', format('%s, %s: volta ao prazo da equipe', public.membro_nome(x.registro), public.acomp_nome(x.ferramenta)), x.registro);
  return jsonb_build_object('status', 'ok');
end $$;
-- o link separado leva à tela certa, e só na conta de quem ele é
create or replace function public.acomp_link(p_id text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); x acomp_excecoes;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  select * into x from acomp_excecoes where id::text = p_id;
  if not found then return jsonb_build_object('status', 'nao_encontrado'); end if;
  if x.registro <> public.portal_registro_atual() then return jsonb_build_object('status', 'outra_pessoa'); end if;
  if x.tipo = 'prazo' and x.prazo <= now() then return jsonb_build_object('status', 'vencido', 'prazo', x.prazo); end if;
  return jsonb_build_object('status', 'ok', 'ferramenta', x.ferramenta, 'prazo', x.prazo, 'href', case x.ferramenta when 'reporte' then '#/acompanhamento/reporte' || coalesce((select '/semana/' || id::text from reporte_ciclos where semana::text = x.referencia and semana <> public.acomp_segunda(public.acomp_hoje())), '') when 'recadastro' then '#/conta/recadastro' else '#/acompanhamento/' || x.ferramenta end);
end $$;

-- lembrar quem falta no reporte e no recadastro
create or replace function public.acomp_lembrar_agora(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(true); v integer[]; c reporte_ciclos; v_um integer := nullif(p ->> 'registro', '')::integer; rc recadastro_campanhas;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  if p ->> 'ferramenta' = 'reporte' then
    select * into c from reporte_ciclos where semana = public.acomp_segunda(coalesce(nullif(p ->> 'referencia', '')::date, public.acomp_hoje()));
    if c.id is null or public.reporte_suspenso(c.semana) then return jsonb_build_object('status', 'encerrado'); end if;
    v := public.reporte_pendentes(c.id); if v_um is not null then v := array(select x from unnest(v) x where x = v_um); end if;
    perform public.acomp_avisar('reporte', public.acomp_momento(z.p), array[x], 'Reporte de liderança', 'Falta o reporte da semana. Prazo: ' || public.acomp_quando(z.p) || '.', '#/acompanhamento/reporte', jsonb_build_object('semana', c.semana, 'prazo', z.p, 'fecha_em', c.fecha_em))
      from unnest(v) x cross join lateral (select public.acomp_prazo_de('reporte', c.semana::text, x, c.prazo) as p) z;
  elsif p ->> 'ferramenta' = 'recadastro' then
    v := array(select m.registro from membros m cross join lateral public.recadastro_devido(m.registro) d left join recadastro_pendencias q on q.campanha = d.campanha and q.registro = m.registro and q.desde is not distinct from d.ciclo
                where public.membro_na_equipe(m.status) and q.concluido_em is null and not public.acomp_dispensado('recadastro', d.campanha, m.registro) and not public.ausencia_vigente(m.registro) and (v_um is null or m.registro = v_um));
    perform public.acomp_avisar('recadastro', coalesce(public.acomp_momento(z.p), 'lembrete'), array[x], 'Recadastro', 'Confira e atualize seus dados no SOMA.', '#/conta/recadastro', jsonb_build_object('titulo', d.titulo, 'prazo', z.p))
      from unnest(v) x cross join lateral public.recadastro_devido(x) d cross join lateral (select public.acomp_prazo_de('recadastro', d.campanha, x, d.prazo) as p) z;
  else return jsonb_build_object('status', 'invalido', 'campo', 'ferramenta'); end if;
  return jsonb_build_object('status', 'ok', 'avisados', cardinality(v));
end $$;

-- ============================================================
-- 8. O QUE É DE CADA UM
-- ============================================================
-- o que espera pela pessoa na PCM e na PERMA. A entrada do portal pergunta isto
create or replace function public.acomp_pendencias(p_reg integer)
returns table (ferramenta text, rodada_id uuid, titulo text, desde timestamptz, prazo timestamptz, bloqueia boolean) language sql stable security definer set search_path = public as $$
  select r.ferramenta, r.id, r.titulo, r.abre_em, z.prazo, t.bloqueia and now() > z.prazo and not public.ausencia_vigente(p_reg)
    from acomp_envios e join acomp_rodadas r on r.id = e.rodada_id and r.estado = 'aberta' join acomp_ferramentas t on t.chave = r.ferramenta and t.ativa
    cross join lateral (select public.acomp_prazo_de(r.ferramenta, r.id::text, p_reg, r.prazo) as prazo) z
   where e.registro = p_reg and e.enviado_em is null and not public.acomp_dispensado(r.ferramenta, r.id::text, p_reg) $$;
create or replace function public.acomp_estado()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual();
begin
  if v_b is not null then return jsonb_build_object('status', v_b, 'pendencias', '[]'::jsonb); end if;
  return jsonb_build_object('status', 'ok', 'gere', public.acomp_gere(), 'pendencias', coalesce((select jsonb_agg(to_jsonb(p) || jsonb_build_object('nome', public.acomp_nome(p.ferramenta), 'href', '#/acompanhamento/' || p.ferramenta) order by p.bloqueia desc, p.prazo) from public.acomp_pendencias(v_reg) p), '[]'::jsonb));
end $$;

create or replace function public.acomp_inicio()
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare v_b text := public.acomp_barrado(); v_reg integer := public.portal_registro_atual(); v jsonb := '[]'::jsonb; f acomp_ferramentas; r acomp_rodadas; e acomp_envios; j jsonb; v_lid boolean; v_seg date := public.acomp_segunda(public.acomp_hoje()); d record; n integer;
begin
  if v_b is not null then return jsonb_build_object('status', v_b); end if;
  v_lid := public.reporte_sou_lider();
  for f in select * from acomp_ferramentas order by array_position(array['reporte', 'pcm', 'perma', 'recadastro', 'inventario'], chave) loop
    j := jsonb_build_object('chave', f.chave, 'nome', public.acomp_nome(f.chave), 'ativa', f.ativa, 'situacao', 'nenhuma');
    if f.chave = 'reporte' then
      j := j || jsonb_build_object('minha', v_lid, 'href', '#/acompanhamento/reporte', 'painel', v_lid and public.reporte_consolidado_pode());
      if v_lid and f.ativa and not public.reporte_suspenso(v_seg) then
        perform public.reporte_ciclo_materializar();
        j := j || coalesce((select jsonb_build_object('situacao', case when q.enviado_em is not null then 'enviado' when b.registro is not null then 'ausente' when now() < c.abre_em then 'agendada' when now() > c.prazo then 'vencido' else 'pendente' end, 'prazo', c.prazo, 'abre_em', c.abre_em)
             from reporte_ciclos c left join reportes q on q.ciclo_id = c.id and q.autor = v_reg and q.modelo = 'lider' left join reporte_cobrancas b on b.ciclo_id = c.id and b.registro = v_reg and b.como = 'ausente' where c.semana = v_seg), '{}'::jsonb);
      elsif v_lid then j := j || '{"situacao":"suspensa"}'::jsonb; end if;
    elsif f.chave in ('pcm', 'perma') then
      j := j || jsonb_build_object('minha', true, 'href', '#/acompanhamento/' || f.chave);
      if f.ativa then
        select q.* into r from acomp_rodadas q join acomp_envios x on x.rodada_id = q.id and x.registro = v_reg where q.ferramenta = f.chave and q.estado in ('aberta', 'encerrada') order by q.estado = 'aberta' desc, q.referencia desc limit 1;
        if found then select * into e from acomp_envios where rodada_id = r.id and registro = v_reg;
          j := j || jsonb_build_object('situacao', public.acomp_situacao(r, e), 'titulo', r.titulo, 'prazo', public.acomp_prazo_de(f.chave, r.id::text, v_reg, r.prazo), 'enviado_em', e.enviado_em); end if;
        j := j || jsonb_build_object('proxima', (select min(abre_em) from acomp_rodadas where ferramenta = f.chave and estado = 'agendada'));
      end if;
      j := j || jsonb_build_object('envios', coalesce((select jsonb_agg(jsonb_build_object('titulo', q.titulo, 'situacao', public.acomp_situacao(q, x), 'enviado_em', x.enviado_em) order by q.referencia desc) from acomp_envios x join acomp_rodadas q on q.id = x.rodada_id and q.estado in ('aberta', 'encerrada') where x.registro = v_reg and q.ferramenta = f.chave), '[]'::jsonb));
    elsif f.chave = 'recadastro' then
      j := j || jsonb_build_object('minha', true, 'href', '#/conta/recadastro', 'enviado_em', (public.cadastro_ultima(v_reg)).confirmado_em);
      select * into d from public.recadastro_devido(v_reg);
      if found then j := j || jsonb_build_object('titulo', d.titulo, 'prazo', d.prazo, 'situacao', case when public.recadastro_concluir(v_reg) then 'enviado' when public.acomp_dispensado('recadastro', d.campanha, v_reg) then 'dispensado' when now() > d.prazo then 'vencido' else 'pendente' end); end if;
    else
      select count(*) into n from patrimonio_campanha_itens i join patrimonio_campanhas c on c.id = i.campanha_id and c.estado = 'aberta' where i.designado = v_reg and i.situacao is null;
      j := j || jsonb_build_object('minha', n > 0 or exists (select 1 from patrimonio_campanha_itens where designado = v_reg), 'href', '#/patrimonio/campanhas', 'faltam', n, 'situacao', case when n > 0 then 'pendente' else 'nenhuma' end,
        'prazo', (select min(c.termina_em) from patrimonio_campanhas c join patrimonio_campanha_itens i on i.campanha_id = c.id where c.estado = 'aberta' and i.designado = v_reg and i.situacao is null));
    end if;
    v := v || j;
  end loop;
  return jsonb_build_object('status', 'ok', 'gere', public.acomp_gere(), 'sou_gestor', v_lid, 'ferramentas', v);
end $$;

-- ============================================================
-- 9. PERMISSÕES
-- ============================================================
do $$
declare f text; n text;
begin
  -- tudo o que esta migração cria nasce fechado; abre-se só o que as telas chamam
  for n in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'acomp\_%' or p.proname like 'pcm\_%' or p.proname like 'perma\_%' or p.proname like 'inventario\_%'
             or p.proname in ('gestores_acima', 'pessoas_abaixo', 'eh_gestor', 'reporte_lideres', 'reporte_datas', 'reporte_fecha_para', 'reporte_semana_ajustar', 'reporte_rotina', 'reporte_pendentes', 'recadastro_devido', 'recadastro_ligar', 'recadastro_rotina')) loop
    execute format('revoke all on function %s from public, anon, authenticated', n); end loop;
  foreach f in array array['acomp_inicio()', 'acomp_estado()', 'acomp_formulario(text)', 'acomp_responder(jsonb)', 'pcm_resultados(integer)', 'perma_resultados()', 'reporte_historico()', 'acomp_painel(text,text)', 'acomp_configurar(jsonb)', 'acomp_rodada_salvar(jsonb)',
    'acomp_rodada_acao(jsonb)', 'acomp_excecao_salvar(jsonb)', 'acomp_excecao_excluir(uuid)', 'acomp_link(text)', 'acomp_lembrar_agora(jsonb)', 'acomp_email_teste(text,text)', 'inventario_acao(jsonb)', 'reporte_semana_salvar(jsonb)', 'reporte_configurar(jsonb)', 'recadastro_campanha_salvar(jsonb)', 'acomp_gere()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- a fila é da função notificar-email
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.acomp_emails_lote(integer), public.acomp_emails_baixa(jsonb) to service_role; end if;
end $$;
select public.conta_ativa_travar();

insert into public.migracoes (id, descricao) values ('3.1.0_1_acompanhamento',
  'SOMA 3.1.0: ferramentas de acompanhamento. Rodadas da PCM e da PERMA com resposta anônima, exceções com link separado, semanas do reporte, recadastro periódico e campanhas agendadas, painel do Depto. de Pessoal')
on conflict (id) do nothing;
