#!/usr/bin/env bash
# Prueba las migraciones y las reglas RLS en un Postgres LOCAL (nunca producción).
# Usa las variables estándar de libpq: PGHOST, PGPORT, PGUSER.
#   PGHOST=localhost PGPORT=5432 PGUSER=postgres ./supabase/tests/run_local.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
DB="campus_test_$$"
psql -d postgres -qc "create database $DB"
trap 'psql -d postgres -qc "drop database $DB" >/dev/null' EXIT
psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/_local_supabase_stub.sql"
for f in "$DIR"/../migrations/*.sql; do
  echo "· aplicando $(basename "$f")"
  psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$f"
done
psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$DIR/rls_test.sql"
