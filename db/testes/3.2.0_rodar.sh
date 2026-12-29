#!/usr/bin/env bash
# Roda o teste da 3.2.0 num banco copiado da tbase (preparar-base.sh).
#   PGHOST/PGPORT/PGUSER apontam para o servidor. Uso, de qualquer pasta: bash db/testes/3.2.0_rodar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export PGOPTIONS='-c timezone=America/Sao_Paulo -c client_min_messages=notice'
P="psql -X -q -v ON_ERROR_STOP=1 -d t320"
dropdb --if-exists t320; createdb -T tbase t320
for f in testes/esqueleto_agenda.sql v28_agenda.sql 2.31.1_agenda_grupos.sql 2.17.0_notas_fotos_e_cartoes.sql v30_emails.sql 2.43.0_conectores.sql; do $P -f "$f" >/dev/null 2>&1 || { echo "falhou: $f"; $P -f "$f"; exit 1; }; done
$P <<'SQL'
-- substitutos do que vem da 2.18.0 e da 3.0
create or replace function acesso_barrado(p_ato_humano boolean default false, p_critico boolean default false) returns text language sql stable as $$
  select coalesce(nullif(current_setting('teste.barrado', true), ''), case when p_ato_humano and conector_atual() is not null then 'so_no_portal' end) $$;
create or replace function caixa_item(p_id text, p_tipo text, p_verbo text, p_peso integer, p_titulo text, p_detalhe text, p_href text, p_de integer default null, p_desde timestamptz default null,
  p_vence timestamptz default null, p_acao jsonb default null, p_servico jsonb default null) returns jsonb language sql stable as $$
  select jsonb_build_object('id', p_id, 'tipo', p_tipo, 'verbo', p_verbo, 'peso', p_peso, 'titulo', p_titulo, 'href', p_href, 'atrasado', false, 'vence_em', p_vence, 'desde', p_desde) $$;
create or replace function caixa_acessos(p_reg integer, p_papel text) returns jsonb language sql stable as $$ select '[]'::jsonb $$;
create or replace function caixa_fonte(p_fonte text, p_reg integer) returns jsonb language sql stable as $$ select '[]'::jsonb $$;
create or replace function acomp_caixa(p_reg integer) returns jsonb language sql stable as $$ select '[]'::jsonb $$;
create or replace function caixa_minha() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create or replace function membro_na_equipe(p_status text) returns boolean language sql immutable as $$ select p_status in ('Ativo', 'Em pausa / avaliação') $$;
create or replace function pedido_ver(p_protocolo text) returns jsonb language sql stable as $$ select '{"status":"nao_encontrado"}'::jsonb $$;
create or replace function papel_ativos(p_papel text) returns integer[] language sql stable as $$ select array_agg(registro) from (select registro from membros where status = 'Ativo' order by registro desc limit 2) x $$;
do $$ begin if to_regprocedure('posso_ver_atividade(uuid)') is null then
  execute 'create function posso_ver_atividade(p uuid) returns boolean language sql stable as ''select exists (select 1 from atividades a where a.id = p and posso_ver_grupo(a.grupo_id))'''; end if; end $$;
SQL
$P -f 3.2.0_1_conector_trackers_e_treinamentos.sql; $P -f 3.2.0_1_conector_trackers_e_treinamentos.sql 2>/dev/null
$P -f testes/3.2.0_1_conector.sql
$P -f 3.2.0_2_rascunho_de_email.sql; $P -f 3.2.0_2_rascunho_de_email.sql 2>/dev/null
$P -f testes/3.2.0_2_rascunho.sql
# as tabelas e os dois horários da 3.1.0_3, tirados dela, com substitutos do que ela chama
$P <<'SQL'
create or replace function acomp_ts(d date, h time) returns timestamptz language sql immutable as $$ select (d + h) at time zone 'America/Sao_Paulo' $$;
create or replace function horas_uteis(p timestamptz, n integer) returns timestamptz language sql stable as $$ select p + make_interval(hours => n) $$;
create or replace function acomp_pessoal() returns integer[] language sql stable as $$ select '{}'::integer[] $$;
create or replace function data_por_extenso(d date) returns text language sql stable as $$ select to_char(d, 'DD/MM/YYYY') $$;
do $$ begin if to_regprocedure('membro_nome(integer)') is null then
  execute 'create function membro_nome(r integer) returns text language sql stable as ''select nome from membros where registro = r'''; end if; end $$;
SQL
sed -n '/^create table if not exists public.reunioes_gerais/,/^);/p;/^create table if not exists public.reuniao_presencas/,/^);/p;/^create table if not exists public.reuniao_faltas/,/^);/p;/^create or replace function public.reuniao_inicio/p;/^create or replace function public.reuniao_fim/p' 3.1.0_3_reunioes_gerais.sql | $P
$P -c "create or replace function reuniao_justificar(p jsonb) returns jsonb language sql as 'select null::jsonb'"
$P -f 3.2.0_3_justificativa_pelo_conector.sql 2>/dev/null; $P -f 3.2.0_3_justificativa_pelo_conector.sql 2>/dev/null
$P -f testes/3.2.0_3_justificativa.sql
# o feed: as tabelas da 2.18.0 e da 2.19.1, tiradas delas, e substitutos de quem pode
$P <<'SQL'
create table if not exists reportes (id uuid primary key default gen_random_uuid(), enviado_em timestamptz);
create table if not exists reporte_sinalizacoes (id uuid primary key default gen_random_uuid(), registro integer, relato text);
create or replace function reporte_sou_lider() returns boolean language sql stable as $$ select current_setting('teste.lider', true) = portal_registro_atual()::text $$;
create or replace function studio_pode_acessar() returns boolean language sql stable as $$ select current_setting('teste.studio', true) = portal_registro_atual()::text $$;
create or replace function conta_ativa() returns boolean language sql stable as $$ select true $$;
create or replace function grupo_por_nome(p_nome text) returns integer language sql stable as $$ select id from grupos where nome = p_nome $$;
create or replace function feed_item_salvar(p jsonb) returns jsonb language sql as $$ select null::jsonb $$;
SQL
sed -n '/^create table if not exists public.feed_itens/,/;$/p' 2.18.0_soma.sql | $P
sed -n '/^alter table public.feed_itens/,/^end \$\$;/p;/^create table if not exists public.feed_slugs/,/;$/p;/^create or replace function public.feed_editor()/,/\$\$;/p;/^create or replace function public.feed_slugificar/,/\$\$;/p' 2.19.1_feed.sql | $P
$P -c "create or replace function feed_item_json(f feed_itens, p boolean) returns jsonb language sql stable as 'select jsonb_build_object(''id'', f.id, ''titulo'', f.titulo)'"
$P -f 3.2.0_4_feed_e_sinalizacao_pelo_conector.sql 2>/dev/null; $P -f 3.2.0_4_feed_e_sinalizacao_pelo_conector.sql 2>/dev/null
$P -f testes/3.2.0_4_feed.sql
# a conexão: sessões do Supabase de mentira, e as funções da 2.18.0, 3.0.0 e 3.1.0 tiradas delas
fn() { sed -n "/^create or replace function public.$2(/,/\\\$\\\$;/p" "$1"; }
$P <<'SQL'
create table if not exists auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid, oauth_client_id uuid, created_at timestamptz default now(), updated_at timestamptz, refreshed_at timestamp, not_after timestamptz, aal text, user_agent text, ip inet);
create table if not exists auth.oauth_consents (id uuid primary key default gen_random_uuid(), user_id uuid, client_id uuid, granted_at timestamptz default now(), revoked_at timestamptz);
create table if not exists contas_bloqueadas (conta uuid primary key, motivo text);
create or replace function conta_externa() returns boolean language sql stable as $$ select false $$;
create or replace function conta_quiosque() returns boolean language sql stable as $$ select false $$;
create or replace function conector_nome(p_id text) returns text language sql stable as $$ select client_name from auth.oauth_clients where id::text = p_id $$;
alter table evento_participantes add column if not exists resposta text;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if; end $$;
SQL
sed -n '/^create table if not exists public.agentes_ia/,/^create index if not exists agentes_conector/p' 3.0.0_6_contas.sql | sed 's/para_que    text not null/para_que    text not null default $$$$/;s/nome        text not null/nome        text not null default $$$$/;s/vence_em    timestamptz not null/& default now() + interval $$90 days$$/' | $P
{ fn 3.0.0_6_contas.sql sessoes_de; fn 3.0.0_6_contas.sql conector_cortado; fn 3.0.0_6_contas.sql conta_impedida; fn 2.18.0_soma.sql notificacao_categorias; fn 3.1.0_6_avisos_e_rotina.sql notificacao_categoria; } | $P
sed -n '/^create or replace function public.api_pre_request/,/^end \$\$;/p' 2.19.1_labbio_base.sql | $P
$P -c "create or replace function conta_ativa() returns boolean language sql stable as 'select not public.conta_impedida(auth.uid())'"
$P -f 3.2.0_5_conexao_e_avisos_do_assistente.sql 2>/dev/null; $P -f 3.2.0_5_conexao_e_avisos_do_assistente.sql 2>/dev/null
$P -f testes/3.2.0_5_conexao.sql
# 3.2.2: o registro automático, com a tela dos agentes da 3.0.0
$P <<'SQL'
create or replace function ato_humano() returns boolean language sql stable as $$ select conector_atual() is null $$;
create or replace function eh_cuidador() returns boolean language sql stable as $$ select coalesce(current_setting('teste.cuida', true), '') = '1' $$;
create or replace function pessoa_json(p_reg integer) returns jsonb language sql stable as $$ select jsonb_build_object('registro', p_reg) $$;
create or replace function vence_no_dia(p_dias integer, p_critico boolean default false) returns timestamptz language sql stable as $$ select now() + make_interval(days => p_dias) $$;
create table if not exists registro_eventos (id bigserial primary key, tipo text, texto text);
create or replace function registrar_ato(p_tipo text, p_acao text, p_texto text, p_registro integer default null, p_item uuid default null, p_sol uuid default null, p_dados jsonb default '{}'::jsonb) returns void language sql as $$
  insert into registro_eventos (tipo, texto) values (p_tipo, p_texto) $$;
SQL
{ fn 3.0.0_6_contas.sql agente_vejo; fn 3.0.0_6_contas.sql agente_situacao_hoje; } | $P
$P -c "create or replace function agente_uso(a agentes_ia) returns timestamptz language sql stable as 'select null::timestamptz'; create or replace function agente_salvar(p jsonb) returns jsonb language sql as 'select null::jsonb'"
$P -f 3.2.2_registro_automatico_do_conector.sql 2>/dev/null; $P -f 3.2.2_registro_automatico_do_conector.sql 2>/dev/null
$P -f testes/3.2.2_registro.sql
# 3.3.0: os agentes com nome
$P <<'SQL'
alter table registro_eventos add column if not exists conector_id text, add column if not exists autor integer, add column if not exists criado_em timestamptz default now();
create table if not exists portal_solicitacoes (id uuid primary key default gen_random_uuid(), protocolo text, titulo text);
create table if not exists solicitacao_eventos (id bigserial primary key, solicitacao_id uuid, autor integer, conector_id text, criado_em timestamptz default now());
create table if not exists auth.oauth_authorizations (authorization_id text, user_id uuid, resource text);
SQL
$P -f 3.3.0_agentes_com_nome.sql 2>/dev/null; $P -f 3.3.0_agentes_com_nome.sql 2>/dev/null
$P -f testes/3.3.0_agentes.sql
