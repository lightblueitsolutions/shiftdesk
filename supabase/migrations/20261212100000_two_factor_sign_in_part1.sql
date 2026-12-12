-- ShiftDesk — Two-factor sign-in, Part 1: data model (LBIT v6.1 §5.7)
--
-- This is schema only. It backs the Role Master and User Master settings
-- added in the same PR — a role's two-factor policy, and whether a given
-- user has it switched on — but nothing here is enforced at sign-in yet.
-- No sign-in flow in this app reads these columns: that is the explicit,
-- separate follow-up (Part 2) this PR's description calls out.
--
-- WAITS LIKE #118 and #120: written here, not applied. Migrations now land
-- through CI after merge to main (§19.2, PR #119), so this file is inert
-- until that lands and this PR itself is merged.
--
-- ---------------------------------------------------------------------------
-- A loud caveat, not just a code comment
-- ---------------------------------------------------------------------------
-- users.two_factor_totp_secret is a plaintext text column. pgsodium is not
-- installed on this project (checked via list_extensions before writing this
-- migration) and supabase_vault's secret store is built for a handful of
-- global application secrets, not one independently-rotated secret per user
-- queried by row — bending it to that shape is exactly the kind of thing
-- this audit is trying to stop people from doing under deadline pressure.
--
-- So: THIS COLUMN MUST NOT HOLD A REAL TOTP SECRET IN PLAINTEXT ONCE PART 2
-- WRITES TO IT. Application-layer encryption (e.g. pgcrypto's pgp_sym_encrypt
-- with a key held outside the database, or an envelope-encryption scheme
-- using a KMS) is a REQUIRED follow-up before the TOTP setup flow (Part 2)
-- is allowed to write a real secret here. Part 1 writes nothing to this
-- column at all — there is no setup flow yet — so nothing is at risk today.
-- The column exists now only so Part 2's migration does not have to touch
-- `users` again.

-- ---------------------------------------------------------------------------
-- roles: two-factor policy (§5.7)
-- ---------------------------------------------------------------------------

alter table roles
  add column two_factor_mode text not null default 'off'
    check (two_factor_mode in ('off', 'optional', 'mandatory')),
  add column two_factor_methods text[] not null default array['email', 'authenticator']::text[],
  add column two_factor_remember_days smallint not null default 0
    check (two_factor_remember_days between 0 and 30),
  add column two_factor_user_can_disable boolean not null default false;

comment on column roles.two_factor_mode is
  '§5.7: Off / Optional / Mandatory two-factor for everyone holding this role. Default Off.';
comment on column roles.two_factor_methods is
  '§5.7: which second factors this role may use. Allowed values ''email'' and ''authenticator''; checked in application code, not a SQL CHECK, so a third method can be added without a migration. Defaults to both.';
comment on column roles.two_factor_remember_days is
  '§5.7: how long "remember this computer" lasts, 0-30 (platform cap). Column default 0 (right for Super Admin/admin-type roles); the Role Master UI suggests 7 for a new non-admin role, but does not force it.';
comment on column roles.two_factor_user_can_disable is
  '§5.7: whether a user holding this role may turn two-factor off for themselves. Ignored once two_factor_mode is ''mandatory'' — the UI hides the control and application code treats the role as non-disable regardless of this value.';

-- ---------------------------------------------------------------------------
-- users: per-user two-factor state (§5.7)
-- ---------------------------------------------------------------------------

alter table users
  add column two_factor_on boolean not null default false,
  add column two_factor_locked boolean not null default false,
  add column two_factor_totp_secret text,
  add column two_factor_totp_confirmed_at timestamptz;

comment on column users.two_factor_on is
  '§5.7: whether this user currently signs in with a second factor.';
comment on column users.two_factor_locked is
  '§5.7: whether the user may turn two_factor_on off themselves. Meaningless noise when their role''s two_factor_mode is ''mandatory'' (nobody may turn it off) or ''off'' (there is nothing to turn off); only live under ''optional''.';
comment on column users.two_factor_totp_secret is
  'PLAINTEXT FOR NOW — SEE THE MIGRATION HEADER. Nothing writes a real secret into this column in Part 1; application-layer encryption is a required follow-up before Part 2''s TOTP setup flow may populate it for real.';
comment on column users.two_factor_totp_confirmed_at is
  '§5.7: when the user finished authenticator-app setup by confirming one generated code. Null means authenticator setup was never completed, whatever two_factor_totp_secret holds.';

-- ---------------------------------------------------------------------------
-- two_factor_backup_codes
-- ---------------------------------------------------------------------------
-- §5.7's backup codes are, per spec, only ever issued to Super Admin users.
-- This codebase has no "Super Admin role" (spec §2 / users_and_rbac.sql: the
-- Entity Super Admin is the `users.is_entity_admin` flag, deliberately kept
-- outside the role system so it can't be deleted along with a custom role).
-- So "Super Admin" below means `is_entity_admin = true`, checked by the RLS
-- policy and, for the generation path Part 2 will add, by server-side code —
-- never by a client-writable column on this table.

create table two_factor_backup_codes (
  id         uuid primary key default gen_random_uuid(),
  entity_id  uuid not null,
  user_id    uuid not null,

  -- sha256 of the code, computed in application code — never the code
  -- itself, matching every other secret/credential hash in this schema
  -- (sign_in_otp_challenges.code_hash, sign_in_otp_challenges.session_hash).
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz not null default now(),

  constraint two_factor_backup_codes_user_fkey
    foreign key (entity_id, user_id) references users (entity_id, id) on delete cascade
);

comment on table two_factor_backup_codes is
  '§5.7 backup codes, Super Admin users only (is_entity_admin = true — see migration header). One-time use: used_at is set and the code never matches again. Generation and reset are server-side actions in Part 2, not something a user or another admin writes into this table directly.';
comment on column two_factor_backup_codes.code_hash is
  'sha256 of the backup code, computed in application code. The raw code is shown once at generation time and never stored.';
comment on column two_factor_backup_codes.used_at is
  'Set the first time the code is redeemed. A used code is never valid again.';

-- Standing rule: every table filtered by entity_id/branch_id gets composite
-- indexes in its creating migration. This table is always looked up by
-- (user checking their own codes) or (entity-scoped admin tooling), so both
-- orders are indexed; user_id alone is covered by the first.
create index two_factor_backup_codes_user_idx on two_factor_backup_codes (user_id);
create index two_factor_backup_codes_entity_idx on two_factor_backup_codes (entity_id);

alter table two_factor_backup_codes enable row level security;

-- A user may only ever see/use their own codes, and only if they are a Super
-- Admin — a non-admin user has no business having a row here at all, but the
-- policy still scopes by identity rather than trusting "no rows exist" to
-- hold forever. Writes (generation, marking used) are confined to the same
-- scope: there is deliberately no path here for one admin to write a code
-- for another user — regeneration-for-someone-else is a separate, audited
-- server-side action (Part 2), not a table grant.
create policy two_factor_backup_codes_select on two_factor_backup_codes
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and user_id = (select app.current_user_id())
      and (select app.is_entity_admin())
    )
  );

create policy two_factor_backup_codes_write on two_factor_backup_codes
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and user_id = (select app.current_user_id())
      and (select app.is_entity_admin())
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and user_id = (select app.current_user_id())
      and (select app.is_entity_admin())
    )
  );

-- `authenticated` already holds table privileges by default (hardened in
-- 20261115082511_harden_anon_access.sql, which revoked only `anon`); RLS
-- above is what actually restricts rows. Revoked explicitly here anyway,
-- matching the other tenant-secret tables (sign_in_otp_challenges and
-- friends) rather than relying on inference.
revoke all on two_factor_backup_codes from anon;
