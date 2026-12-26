#!/usr/bin/env bash
# Os testes da 3.0.0. A partir de um banco com a cadeia até a 2.43.0:
#   PGHOST/PGPORT/PGUSER apontam para um PostgreSQL 16 local
#   bash testes/3.0.0_rodar.sh BANCO_BASE [so-este-teste.sql ...]
# Monta uma cópia, aplica o esqueleto e as partes 1 a 7, 9 e 10 DUAS vezes, e roda
# cada teste numa cópia limpa dessa. A parte 8 só entra no teste das portas.
set -euo pipefail
cd "$(dirname "$0")/.."
base=$1; shift
P="psql -X -q -v ON_ERROR_STOP=1"
dropdb --if-exists t30_modelo; createdb -T "$base" t30_modelo
$P -d t30_modelo -f testes/3.0.0_esqueleto.sql >/dev/null
# as seis funções que a 3.0.0 troca, como eram: é o que se guarda antes de publicar
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
$P -At -d t30_modelo -c "select pg_get_functiondef(oid) || ';' from pg_proc where pronamespace = 'public'::regnamespace and proname in ('conta_ativa', 'papeis_atuais', 'portal_registro_atual', 'pessoal_solicitacao_decidir', 'tg_card_solicitacao', 'reporte_sou_lider')" > "$T/antes.sql"
for v in 1 2; do for f in 3.0.0_[1-7]_*.sql 3.0.0_9_*.sql 3.0.0_10_*.sql; do PGOPTIONS="-c client_min_messages=warning" $P -d t30_modelo -f "$f" >/dev/null; done; done
echo "partes 1 a 7, 9 e 10 aplicadas duas vezes, sem erro"
total=0
if [ $# -eq 0 ]; then set -- 3.0.0_t*.sql; cd testes; set -- 3.0.0_t*.sql; cd ..; fi
for t in "$@"; do
  dropdb --if-exists t30_teste; createdb -T t30_modelo t30_teste
  saida=$($P -v antes="$T/antes.sql" -d t30_teste -f "testes/$t" 2>&1) || { echo "$saida" | tail -25; echo "FALHOU $t"; exit 1; }
  n=$(echo "$saida" | grep -c "  ok   " || true); total=$((total + n)); echo "$t: $n ok"
  echo "$saida" | grep "tempo" || true
done
echo "total: $total asserções"
