#!/usr/bin/env bash
# Roda o teste da 3.3.0 num banco copiado da tbase (preparar-base.sh).
#   PGHOST/PGPORT/PGUSER apontam para o servidor. Uso, de qualquer pasta: bash db/testes/3.3.0_rodar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
export PGOPTIONS='-c timezone=America/Sao_Paulo -c client_min_messages=notice'
P="psql -X -q -v ON_ERROR_STOP=1 -d t330"
dropdb --if-exists t330; createdb -T tbase t330
for f in testes/esqueleto_agenda.sql v28_agenda.sql 2.31.1_agenda_grupos.sql; do $P -f "$f" >/dev/null 2>&1 || { echo "falhou: $f"; $P -f "$f"; exit 1; }; done
$P -c "create table if not exists migracoes (id text primary key, descricao text, aplicada_em timestamptz default now())" 2>/dev/null
$P -c "create table if not exists portal_agendas (registro integer primary key, ativo boolean, compartilha_titulos boolean);
  create table if not exists portal_agenda_blocos (registro integer, inicio timestamptz, fim timestamptz, dia_inteiro boolean, titulo text);" 2>/dev/null
sed -n '/^create or replace function public.portal_agenda_ocupacao/,/^\$\$;/p' aplicadas/soma_v13_agenda_unificada.sql | $P
sed -n '/^create or replace function public.agenda_envios_lote/,/^end \$\$;/p' 2.18.0_soma.sql | $P
# em produção as funções foram coladas do Windows, com \r\n: o remendo tem de achar os trechos assim também
$P <<'SQL'
do $$ declare f text; begin
  foreach f in array array['agenda_evento(uuid)','agenda_evento_salvar(jsonb)','agenda_envios_lote(integer)','portal_agenda_ocupacao(integer[],timestamptz,timestamptz)'] loop
    execute replace(pg_get_functiondef(f::regprocedure), chr(10), chr(13) || chr(10)); end loop;
end $$;
SQL
$P -f 3.3.0_evento_com_escalas.sql; $P -f 3.3.0_evento_com_escalas.sql 2>/dev/null
$P -f testes/3.3.0_evento_com_escalas.sql
