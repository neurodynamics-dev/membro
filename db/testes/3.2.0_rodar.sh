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
