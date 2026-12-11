#!/usr/bin/env bash
# BUG-09: 20 parallel wrong passwords on one account → at most 5 are booked
# (only booked attempts go on to Supabase Auth).
set -euo pipefail
q() { psql -qXAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
KEY=par-account-key
q "delete from public.sign_in_password_attempts where identity_hash like 'par-%'"
out=$(mktemp)
for i in $(seq 20); do
  q "select public.register_password_attempt(array['par-typed-$i', '$KEY'], null, 5, 30, 15) is not null" >>"$out" &
done
wait
allowed=$(grep -c '^t$' "$out" || true)
q "delete from public.sign_in_password_attempts where identity_hash like 'par-%'"
[ "$allowed" = 5 ] || { echo "expected 5 attempts allowed, got $allowed"; exit 1; }
