#!/usr/bin/env bash
# Os testes da 3.1.0 e da 3.1.1. A partir de um banco com a 3.0.0 aplicada (o t30_modelo
# que o 3.0.0_rodar.sh deixa):
#   PGHOST/PGPORT/PGUSER apontam para um PostgreSQL 16 local
#   bash testes/3.1.0_rodar.sh BANCO_BASE [so-este-teste.sql ...]
# Monta uma cópia, aplica as partes DUAS vezes, confere o corpo das funções e
# roda cada teste numa cópia limpa.
set -euo pipefail
cd "$(dirname "$0")/.."
base=$1; shift
P="psql -X -q -v ON_ERROR_STOP=1"
export PGOPTIONS="-c client_min_messages=warning"
dropdb --if-exists t31_modelo; createdb -T "$base" t31_modelo
for v in 1 2; do for f in 3.1.0_[1-6]_*.sql 3.1.1_*.sql; do $P -d t31_modelo -f "$f" >/dev/null; done; done
$P -d t31_modelo -f testes/3.1.0_corpos.sql >/dev/null
echo "$(ls 3.1.0_[1-6]_*.sql 3.1.1_*.sql | wc -l) partes aplicadas duas vezes, sem erro"
# um laço sem fim falha em vez de prender o teste
export PGOPTIONS="-c statement_timeout=30000"
total=0
if [ $# -eq 0 ]; then cd testes; set -- 3.1.[01]_t*.sql; cd ..; fi
for t in "$@"; do
  dropdb --if-exists t31_teste 2>/dev/null; createdb -T t31_modelo t31_teste
  saida=$($P -d t31_teste -f "testes/$t" 2>&1) || { echo "$saida" | sed 's/^psql:[^ ]* //' | tail -25; echo "FALHOU $t"; exit 1; }
  n=$(echo "$saida" | grep -c "  ok   " || true); total=$((total + n)); echo "$t: $n ok"
done
echo "total: $total asserções"
