-- ShiftDesk — sign-in OTP and password-lockout storage
--
-- Backs the new sign-in flow (spec: sign-in-flow-standard.md): email OTP as
-- an alternative to a password, and a rate limit on repeated wrong passwords.
-- Both tables are platform-wide, not tenant data — accessed only by the
-- server actions in src/lib/auth, through the service role, before any
-- tenant-scoped session exists. No policy is added; Supabase's auto-RLS
-- leaves them with RLS on and zero grants, which is exactly right: nothing
-- reaches them except the service role.
--
-- No row is ever keyed by the raw code, email or mobile number — only by a
-- SHA-256 hash of the identity typed and (for a real match) the user's id —
-- so a copy of this table leaks no address and no live code.

-- ---------------------------------------------------------------------------
-- Password sign-in attempts (section 2's "Too many attempts" lockout)
-- ---------------------------------------------------------------------------

create table sign_in_password_attempts (
  id            uuid primary key default gen_random_uuid(),
  identity_hash text not null,
  ip            text,
  created_at    timestamptz not null default now()
);

comment on table sign_in_password_attempts is
  'One row per failed password sign-in. Counted over a 15-minute window to lock an identity out after repeated failures (sign-in-flow-standard.md §2).';
comment on column sign_in_password_attempts.identity_hash is
  'sha256 of the trimmed, lowercased value typed in the identity field. Never the value itself — this table must not become an address book on compromise.';

create index sign_in_password_attempts_identity_idx on sign_in_password_attempts (identity_hash, created_at desc);
create index sign_in_password_attempts_ip_idx on sign_in_password_attempts (ip, created_at desc);

revoke all on sign_in_password_attempts from anon, authenticated;

-- ---------------------------------------------------------------------------
-- OTP challenges (sections 3–5)
-- ---------------------------------------------------------------------------

create table sign_in_otp_challenges (
  id              uuid primary key default gen_random_uuid(),

  -- Set only when the typed identity resolved to a real, active account.
  -- Null means the screen still runs through every step identically — the
  -- "enter the OTP" line and timings don't change — but no code can ever
  -- verify, so existence is never revealed by behaviour.
  target_user_id  uuid references users (id) on delete cascade,
  identity_hash   text not null,

  channel         text not null default 'email' check (channel in ('email')),

  code_hash       text not null,
  session_hash    text not null,

  send_count      smallint not null default 1,
  attempts        smallint not null default 0,

  ip              text,
  user_agent      text,

  last_sent_at    timestamptz not null default now(),
  expires_at      timestamptz not null,
  verified_at     timestamptz,
  consumed_at     timestamptz,
  burned_at       timestamptz,

  created_at      timestamptz not null default now()
);

comment on table sign_in_otp_challenges is
  'One row per "send an OTP" attempt on the sign-in page. Single-use, hashed, short-lived (sign-in-flow-standard.md §4-5). Never logs the code, email or mobile number — see identity_hash.';
comment on column sign_in_otp_challenges.identity_hash is
  'sha256 of the trimmed, lowercased identity typed, for the per-account 5-minute send cap even when target_user_id is null.';
comment on column sign_in_otp_challenges.session_hash is
  'sha256 of the token held in the browser''s cookie. The row is found by this hash, never by a sequential id, so a leaked log line cannot be replayed into a cookie.';

create unique index sign_in_otp_challenges_session_idx on sign_in_otp_challenges (session_hash);
create index sign_in_otp_challenges_user_idx on sign_in_otp_challenges (target_user_id, created_at desc);
create index sign_in_otp_challenges_identity_idx on sign_in_otp_challenges (identity_hash, created_at desc);
create index sign_in_otp_challenges_ip_idx on sign_in_otp_challenges (ip, created_at desc);

revoke all on sign_in_otp_challenges from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Sign-in audit events (§5: "audit only the event ... with the account id")
-- ---------------------------------------------------------------------------
-- Deliberately not `audit_logs`: that table is a tenant's own change trail
-- (entity_id not null, a fixed `audit_action` enum of row-level actions) and
-- a sign-in attempt is neither tenant-scoped nor a data change — it can
-- happen before any account is even identified.

create table sign_in_audit_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references users (id) on delete set null,
  event      text not null check (event in ('otp_sent', 'otp_verified', 'otp_failed')),
  created_at timestamptz not null default now()
);

comment on table sign_in_audit_events is
  'sign-in-flow-standard.md §5: "Audit only the event ... with the account id." Never the code, email or mobile number.';

create index sign_in_audit_events_user_idx on sign_in_audit_events (user_id, created_at desc);

revoke all on sign_in_audit_events from anon, authenticated;

-- Belt and braces: the auto-RLS event trigger did not fire for these on
-- apply, so switch RLS on explicitly. No policies — service role only.
alter table sign_in_password_attempts enable row level security;
alter table sign_in_otp_challenges enable row level security;
alter table sign_in_audit_events enable row level security;
