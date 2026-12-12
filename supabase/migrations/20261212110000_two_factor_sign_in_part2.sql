-- ShiftDesk — Two-factor sign-in, Part 2: enforcement plumbing (LBIT v6.1 §5.7)
--
-- Part 1 (20261212100000) added the columns and the backup-codes table but
-- wrote nothing to them and enforced nothing at sign-in. This migration adds
-- only what Part 2's application code needs beyond that:
--
--   - two_factor_remembered_devices: backs "remember this computer".
--   - two_factor_session_verifications: marks that the *current* sign-in
--     already cleared its second factor, so the gate in the app layout does
--     not ask again on every page load of the same login.
--   - two_factor_login_challenges: a second-factor email code, issued to an
--     already-authenticated session. Deliberately a separate table from
--     sign_in_otp_challenges (first-factor, pre-session, identity-keyed)
--     rather than a reused one, so a bug in one flow's row shape or RLS can
--     never let a request keyed for one flow be replayed against the other.
--   - four SECURITY DEFINER functions, narrowly scoped to the columns they
--     touch, following the house pattern (public.complete_password_change
--     in 20261115120000_guard_privilege_escalation.sql): RLS's users_write
--     policy requires users.manage, which an ordinary user signing themselves
--     up for an authenticator app does not hold and must not need.
--
-- WAITS LIKE #118, #120 and Part 1 itself: written here, not applied.
-- Migrations land through CI after merge to main (§19.2); this file is inert
-- until that lands and this PR is merged. Nothing here is run against the
-- live database by this change.
--
-- ---------------------------------------------------------------------------
-- two_factor_remembered_devices
-- ---------------------------------------------------------------------------
-- "Remember this computer" (roles.two_factor_remember_days). Same shape as
-- sign_in_otp_challenges: the browser holds a random token in a cookie, only
-- its sha256 is stored, and a lookup match is the only thing that matters —
-- there is nothing here an attacker could read back into a working token.

create table two_factor_remembered_devices (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null,
  user_id     uuid not null,
  device_hash text not null,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),

  constraint two_factor_remembered_devices_user_fkey
    foreign key (entity_id, user_id) references users (entity_id, id) on delete cascade
);

comment on table two_factor_remembered_devices is
  '§5.7 "remember this computer". One row per device a user chose to remember; device_hash is sha256 of the cookie token, never the token itself. A role with two_factor_remember_days = 0 never gets a row written for it (0 days means always ask).';

create unique index two_factor_remembered_devices_hash_idx on two_factor_remembered_devices (device_hash);
create index two_factor_remembered_devices_user_idx on two_factor_remembered_devices (user_id);
create index two_factor_remembered_devices_entity_idx on two_factor_remembered_devices (entity_id);

alter table two_factor_remembered_devices enable row level security;

create policy two_factor_remembered_devices_select on two_factor_remembered_devices
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  );

create policy two_factor_remembered_devices_write on two_factor_remembered_devices
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  );

revoke all on two_factor_remembered_devices from anon;

-- ---------------------------------------------------------------------------
-- two_factor_session_verifications
-- ---------------------------------------------------------------------------
-- "This login already passed its second factor." Short-lived on purpose
-- (capped at 24h below, and cleared explicitly on sign-out) — it is not the
-- remember-device mechanism above, only a guard against re-asking for a code
-- on every single page request within one sign-in.

create table two_factor_session_verifications (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null,
  user_id     uuid not null,
  token_hash  text not null,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),

  constraint two_factor_session_verifications_user_fkey
    foreign key (entity_id, user_id) references users (entity_id, id) on delete cascade
);

comment on table two_factor_session_verifications is
  '§5.7: marks that the current browser session already cleared its second factor, so the app layout gate does not ask again on every page load. Not "remember this computer" — see two_factor_remembered_devices for that.';

create unique index two_factor_session_verifications_hash_idx on two_factor_session_verifications (token_hash);
create index two_factor_session_verifications_user_idx on two_factor_session_verifications (user_id);

alter table two_factor_session_verifications enable row level security;

create policy two_factor_session_verifications_select on two_factor_session_verifications
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  );

create policy two_factor_session_verifications_write on two_factor_session_verifications
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  );

revoke all on two_factor_session_verifications from anon;

-- ---------------------------------------------------------------------------
-- two_factor_login_challenges
-- ---------------------------------------------------------------------------
-- A second-factor email code, sent to a user who is already signed in (first
-- factor already passed). Mirrors sign_in_otp_challenges' hashed-code shape,
-- but keyed by user_id because there is a real session already — there is no
-- "unknown identity" case to disguise here.

create table two_factor_login_challenges (
  id           uuid primary key default gen_random_uuid(),
  entity_id    uuid not null,
  user_id      uuid not null,
  code_hash    text not null,
  session_hash text not null,
  send_count   smallint not null default 1,
  attempts     smallint not null default 0,
  last_sent_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  consumed_at  timestamptz,
  burned_at    timestamptz,
  created_at   timestamptz not null default now(),

  constraint two_factor_login_challenges_user_fkey
    foreign key (entity_id, user_id) references users (entity_id, id) on delete cascade
);

comment on table two_factor_login_challenges is
  '§5.7: second-factor email codes, issued only to an already-authenticated user. Separate table from sign_in_otp_challenges on purpose — see migration header.';

create unique index two_factor_login_challenges_session_idx on two_factor_login_challenges (session_hash);
create index two_factor_login_challenges_user_idx on two_factor_login_challenges (user_id);

alter table two_factor_login_challenges enable row level security;

create policy two_factor_login_challenges_select on two_factor_login_challenges
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  );

create policy two_factor_login_challenges_write on two_factor_login_challenges
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id()) and user_id = (select app.current_user_id()))
  );

revoke all on two_factor_login_challenges from anon;

-- ---------------------------------------------------------------------------
-- consume_two_factor_login_attempt: the same atomic-guess pattern as
-- consume_otp_attempt (20261211092000_atomic_otp_attempts.sql), for the
-- second-factor email challenge above.
-- ---------------------------------------------------------------------------

create or replace function public.consume_two_factor_login_attempt(p_challenge_id uuid, p_max smallint)
returns table (id uuid, code_hash text, attempts smallint)
language sql
volatile
security invoker
set search_path = ''
as $$
  update public.two_factor_login_challenges t
  set attempts = t.attempts + 1
  where t.id = p_challenge_id
    and t.attempts < p_max
    and t.burned_at is null
    and t.consumed_at is null
    and t.expires_at > now()
  returning t.id, t.code_hash, t.attempts;
$$;

revoke all on function public.consume_two_factor_login_attempt(uuid, smallint) from public, anon;
grant execute on function public.consume_two_factor_login_attempt(uuid, smallint) to authenticated;

-- ---------------------------------------------------------------------------
-- Self-service TOTP setup, narrowly scoped like complete_password_change.
-- ---------------------------------------------------------------------------
-- Writing users.two_factor_totp_secret/confirmed_at/on requires users.manage
-- under the existing users_write RLS policy, which an ordinary user does not
-- hold for their own row (by design — see 20261115081054_rls_tenancy.sql).
-- These three functions touch exactly the columns named, on exactly the
-- caller's own active row, and nothing else.

create or replace function public.begin_totp_setup(p_secret_encrypted text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_mode text;
begin
  select r.two_factor_mode into v_mode
  from public.users u
  join public.roles r on r.id = u.role_id
  where u.auth_user_id = auth.uid() and u.is_active;

  if v_mode is null or v_mode = 'off' then
    raise exception 'Two-factor authentication is not enabled for your role'
      using errcode = '42501';
  end if;

  -- A fresh secret always needs a fresh confirmation.
  update public.users
  set two_factor_totp_secret = p_secret_encrypted,
      two_factor_totp_confirmed_at = null
  where auth_user_id = auth.uid()
    and is_active;
end;
$$;

revoke all on function public.begin_totp_setup(text) from public, anon;
grant execute on function public.begin_totp_setup(text) to authenticated;

create or replace function public.confirm_totp_setup()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_mode text;
begin
  select r.two_factor_mode into v_mode
  from public.users u
  join public.roles r on r.id = u.role_id
  where u.auth_user_id = auth.uid() and u.is_active;

  update public.users
  set two_factor_totp_confirmed_at = now(),
      -- Under "optional" this is what actually turns 2FA on for the user;
      -- under "mandatory" two_factor_on is already true (set when the role
      -- or user record is saved — see applyTwoFactorPolicy); under "off"
      -- begin_totp_setup above already refused to get this far.
      two_factor_on = case when v_mode = 'optional' then true else two_factor_on end
  where auth_user_id = auth.uid()
    and is_active
    and two_factor_totp_secret is not null;
end;
$$;

revoke all on function public.confirm_totp_setup() from public, anon;
grant execute on function public.confirm_totp_setup() to authenticated;

create or replace function public.disable_two_factor_self()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_mode text;
  v_locked boolean;
begin
  select r.two_factor_mode, u.two_factor_locked into v_mode, v_locked
  from public.users u
  join public.roles r on r.id = u.role_id
  where u.auth_user_id = auth.uid() and u.is_active;

  if v_mode = 'mandatory' then
    raise exception 'Your role requires two-factor authentication; you cannot turn it off'
      using errcode = '42501';
  end if;

  if v_locked then
    raise exception 'An administrator has locked two-factor authentication on for your account'
      using errcode = '42501';
  end if;

  update public.users
  set two_factor_on = false
  where auth_user_id = auth.uid()
    and is_active;
end;
$$;

revoke all on function public.disable_two_factor_self() from public, anon;
grant execute on function public.disable_two_factor_self() to authenticated;

-- ---------------------------------------------------------------------------
-- admin_reset_two_factor: a Super Admin/users.manage action on SOMEONE
-- ELSE'S row, touching two tables (users + their backup codes) — the kind of
-- write the audit's clash decision #1 (writes through one checked database
-- function) calls for, rather than ad-hoc RLS-protected writes from two
-- separate client calls.
-- ---------------------------------------------------------------------------

create or replace function public.admin_reset_two_factor(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_entity uuid;
  v_is_admin boolean := (select app.is_entity_admin());
  v_has_permission boolean := (select app.has_permission('users.manage'));
  v_target_entity uuid;
begin
  if not (select app.is_platform_admin()) and not v_is_admin and not v_has_permission then
    raise exception 'You do not have permission to reset two-factor authentication for this user'
      using errcode = '42501';
  end if;

  v_caller_entity := (select app.current_entity_id());

  select entity_id into v_target_entity from public.users where id = p_user_id;
  if v_target_entity is null or (v_target_entity is distinct from v_caller_entity and not (select app.is_platform_admin())) then
    raise exception 'User not found'
      using errcode = '42501';
  end if;

  update public.users
  set two_factor_totp_secret = null,
      two_factor_totp_confirmed_at = null,
      two_factor_on = false
  where id = p_user_id
    and entity_id = v_target_entity;

  delete from public.two_factor_backup_codes
  where user_id = p_user_id
    and entity_id = v_target_entity;
end;
$$;

revoke all on function public.admin_reset_two_factor(uuid) from public, anon;
grant execute on function public.admin_reset_two_factor(uuid) to authenticated;
