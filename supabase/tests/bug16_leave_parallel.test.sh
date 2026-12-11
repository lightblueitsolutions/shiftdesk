#!/usr/bin/env bash
# BUG-16: two overlapping submits of the same leave dates → one request, one
# 23505. The first session holds its transaction open for 2 s so the second
# always runs while the first is uncommitted.
set -euo pipefail
q() { psql -qXAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
DOC=d0000000-0000-0000-0000-000000000002
CALL="select test.as_user('01'); select public.apply_leave('$DOC', 'emergency', array['2027-04-14']::date[], 'bug16-parallel');"
cleanup() {
  q "delete from public.leave_request_dates where doctor_id = '$DOC' and leave_date = '2027-04-14';
     delete from public.leave_requests r where r.doctor_id = '$DOC' and r.reason = 'bug16-parallel';"
}
cleanup
out=$(mktemp)
psql -qXAt -d "$DB" -c "begin; $CALL select pg_sleep(2); commit;" >/dev/null 2>>"$out" &
sleep 0.5
psql -qXAt -d "$DB" -c "$CALL" >/dev/null 2>>"$out" || true
wait
created=$(q "select count(*) from public.leave_requests where doctor_id = '$DOC' and reason = 'bug16-parallel'")
dupes=$(grep -c "already in another leave request" "$out" || true)
cleanup
[ "$created" = 1 ] || { echo "expected 1 request, got $created"; cat "$out"; exit 1; }
[ "$dupes" = 1 ] || { echo "expected 1 duplicate refusal, got $dupes"; cat "$out"; exit 1; }
