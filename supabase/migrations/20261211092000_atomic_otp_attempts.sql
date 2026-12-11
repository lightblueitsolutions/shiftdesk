-- BUG-03 (audit 11 Dec 2026): the sign-in OTP and the provisioning code
-- could be brute-forced with parallel requests.
--
-- verifyOtpAction read the challenge, compared the code, then wrote
-- attempts + 1 in a separate statement: 1,000 parallel requests on one
-- cookie all read attempts = 0 and each got a guess. A resend also reset
-- attempts to 0. The provisioning gate had the same shape, and its
-- one-strike passphrase could likewise be tried in parallel before the
-- burn landed.
--
-- Each function below spends or claims in ONE update ... returning, so the
-- row lock serialises concurrent callers: the number of code comparisons
-- per challenge can never exceed p_max, and only one request can ever win.
-- All are service-role only; the tables have no client policies.

-- ---------------------------------------------------------------------------
-- Sign-in OTP
-- ---------------------------------------------------------------------------

-- Spends one guess. Returns the code hash to compare against only when a
-- guess was still allowed; no row means burned, used up, consumed or expired.
-- The guess that reaches p_max burns the challenge in the same statement.
create or replace function public.consume_otp_attempt(p_challenge_id uuid, p_max integer)
returns table (attempts integer, code_hash text)
language sql
security definer
set search_path = ''
as $$
  update public.sign_in_otp_challenges c
  set attempts = c.attempts + 1,
      burned_at = case when c.attempts + 1 >= p_max then now() else c.burned_at end
  where c.id = p_challenge_id
    and c.burned_at is null
    and c.consumed_at is null
    and c.expires_at > now()
    and c.attempts < p_max
  returning c.attempts, c.code_hash;
$$;

-- Marks a challenge used. True for exactly one caller, so two requests that
-- both typed the right code cannot both mint a session.
create or replace function public.claim_otp_challenge(p_challenge_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    update public.sign_in_otp_challenges c
    set verified_at = now(), consumed_at = now()
    where c.id = p_challenge_id
      and c.consumed_at is null
      and c.burned_at is null
      and c.expires_at > now()
    returning c.id
  )
  select exists (select 1 from claimed);
$$;

-- ---------------------------------------------------------------------------
-- Provisioning gate
-- ---------------------------------------------------------------------------

create or replace function public.consume_provisioning_attempt(p_challenge_id uuid, p_max integer)
returns table (attempts integer, otp_hash text)
language sql
security definer
set search_path = ''
as $$
  update public.provisioning_challenges c
  set otp_attempts = c.otp_attempts + 1,
      burned_at = case when c.otp_attempts + 1 >= p_max then now() else c.burned_at end
  where c.id = p_challenge_id
    and c.burned_at is null
    and c.consumed_at is null
    and c.otp_verified_at is null
    and c.expires_at > now()
    and c.otp_attempts < p_max
  returning c.otp_attempts::integer, c.otp_hash;
$$;

create or replace function public.claim_provisioning_otp(p_challenge_id uuid, p_session_minutes integer)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    update public.provisioning_challenges c
    set otp_verified_at = now(),
        expires_at = now() + make_interval(mins => p_session_minutes)
    where c.id = p_challenge_id
      and c.otp_verified_at is null
      and c.burned_at is null
      and c.consumed_at is null
      and c.expires_at > now()
    returning c.id
  )
  select exists (select 1 from claimed);
$$;

-- The passphrase gets one try per challenge. The try is claimed before the
-- comparison, so parallel requests cannot each get a guess in before the
-- wrong one burns the row.
alter table public.provisioning_challenges
  add column passphrase_tried_at timestamptz;

comment on column public.provisioning_challenges.passphrase_tried_at is
  'Set when the one passphrase try is claimed (BUG-03). Only the request that set it may compare the passphrase.';

create or replace function public.claim_provisioning_passphrase_try(p_challenge_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    update public.provisioning_challenges c
    set passphrase_tried_at = now()
    where c.id = p_challenge_id
      and c.passphrase_tried_at is null
      and c.otp_verified_at is not null
      and c.passphrase_verified_at is null
      and c.burned_at is null
      and c.consumed_at is null
      and c.expires_at > now()
    returning c.id
  )
  select exists (select 1 from claimed);
$$;

revoke all on function public.consume_otp_attempt(uuid, integer) from public, anon, authenticated;
revoke all on function public.claim_otp_challenge(uuid) from public, anon, authenticated;
revoke all on function public.consume_provisioning_attempt(uuid, integer) from public, anon, authenticated;
revoke all on function public.claim_provisioning_otp(uuid, integer) from public, anon, authenticated;
revoke all on function public.claim_provisioning_passphrase_try(uuid) from public, anon, authenticated;
grant execute on function public.consume_otp_attempt(uuid, integer) to service_role;
grant execute on function public.claim_otp_challenge(uuid) to service_role;
grant execute on function public.consume_provisioning_attempt(uuid, integer) to service_role;
grant execute on function public.claim_provisioning_otp(uuid, integer) to service_role;
grant execute on function public.claim_provisioning_passphrase_try(uuid) to service_role;
