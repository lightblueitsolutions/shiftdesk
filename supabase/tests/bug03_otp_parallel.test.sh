#!/usr/bin/env bash
# BUG-03: 50 parallel guesses on one challenge → exactly MAX (3) are allowed.
set -euo pipefail
q() { psql -qXAt -v ON_ERROR_STOP=1 -d "$DB" -c "$1"; }
ID=0c000000-0000-0000-0000-0000000000ee
q "delete from public.sign_in_otp_challenges where id = '$ID'"
q "insert into public.sign_in_otp_challenges (id, identity_hash, code_hash, session_hash, expires_at)
   values ('$ID', 'x', 'h', 's-par', now() + interval '10 minutes')"
out=$(mktemp)
for _ in $(seq 50); do
  q "select count(*) from public.consume_otp_attempt('$ID', 3)" >>"$out" &
done
wait
allowed=$(grep -c '^1$' "$out" || true)
state=$(q "select attempts || ',' || (burned_at is not null) from public.sign_in_otp_challenges where id = '$ID'")
q "delete from public.sign_in_otp_challenges where id = '$ID'"
[ "$allowed" = 3 ] || { echo "expected 3 guesses allowed, got $allowed"; exit 1; }
[ "$state" = "3,true" ] || { echo "expected attempts=3 and burned, got $state"; exit 1; }
