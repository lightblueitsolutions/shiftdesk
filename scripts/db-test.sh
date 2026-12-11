#!/usr/bin/env bash
# Runs the SQL tests in supabase/tests against a throwaway local Postgres 16.
#
#   PGHOST/PGPORT/PGUSER point at a running server you are allowed to create
#   databases on (defaults: /tmp/pg, 54329, postgres). The script creates a
#   fresh database, loads supabase/tests/_bootstrap.sql (Supabase stand-ins),
#   applies every migration in filename order, then runs each test file.
#   Each test file wraps itself in begin/rollback and raises on failure.
#
# pg_cron is not shipped with stock Postgres: the migrations need a
# pg_cron extension to exist. scripts/pg_cron_stub/ holds a stub; copy its two
# files into "$(pg_config --sharedir)/extension" once.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGHOST="${PGHOST:-/tmp/pg}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
DB="${DB_TEST_NAME:-shiftdesk_test}"
psql -qX -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null
run() { psql -qX -v ON_ERROR_STOP=1 -d "$DB" -f "$1" >/dev/null; }
run supabase/tests/_bootstrap.sql
for f in supabase/migrations/*.sql; do
  run "$f" || { echo "migration failed: $f" >&2; exit 1; }
done
run supabase/tests/_fixtures.sql
status=0
for t in supabase/tests/[0-9a-z]*.test.sql; do
  [ -e "$t" ] || continue
  if psql -qX -v ON_ERROR_STOP=1 -d "$DB" -f "$t" >/tmp/db-test.out 2>&1; then
    echo "ok   $t"
  else
    echo "FAIL $t"; sed 's/^/     /' /tmp/db-test.out; status=1
  fi
done
# Shell tests: for behaviour one session can't show, such as concurrency.
# They get PGHOST/PGPORT/PGUSER and DB, and exit non-zero on failure.
for t in supabase/tests/[0-9a-z]*.test.sh; do
  [ -e "$t" ] || continue
  if DB="$DB" bash "$t" >/tmp/db-test.out 2>&1; then
    echo "ok   $t"
  else
    echo "FAIL $t"; sed 's/^/     /' /tmp/db-test.out; status=1
  fi
done
exit $status
