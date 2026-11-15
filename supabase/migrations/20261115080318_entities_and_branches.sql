-- ShiftDesk — Entities and Branches
--
-- The two-level tenancy spine (spec §2). An Entity is the tenant and holds
-- legal identity, billing and the Entity-wide toggles. A Branch holds
-- everything operational: doctors, shifts, attendance and fee reports all hang
-- off a Branch, never off the Entity directly.
--
-- Which settings live at which level is taken verbatim from the "What Lives
-- Where" table in spec §2. Getting this wrong is the expensive mistake, since
-- moving a setting between levels later means migrating live tenant config.
--
-- RLS for these tables is applied in 20261115000700_rls_tenancy.sql, once the
-- tenant-scoped helper functions exist.

-- ---------------------------------------------------------------------------
-- Entities (tenants)
-- ---------------------------------------------------------------------------

create table entities (
  id                      uuid primary key default gen_random_uuid(),

  -- Legal identity (Organisation Master → Legal Identity card)
  legal_name              text not null,
  trade_name              text,
  entity_type             text,
  cin_llpin               text,
  incorporation_date      date,
  pan                     text,

  -- Contact and identity
  shiftdesk_company_id    text not null unique,
  super_admin_email       citext not null,
  super_admin_phone       text,
  support_email           citext,
  support_phone           text,
  website                 text,
  timezone                text not null default 'Asia/Kolkata',

  -- Subscription (spec §15). Lifecycle is advanced by hand: billing is manual
  -- in V1, so there is no automated non-payment detection to drive it.
  subscription_tier       subscription_tier not null default 'desk',
  subscription_status     subscription_status not null default 'active',
  subscription_started_on date,
  grace_until             date,

  -- Spec §9: the Section 194J default rate, set per Entity and overridable per
  -- doctor for a lower-deduction certificate or a missing PAN.
  default_tds_rate        numeric(5, 2) not null default 10.00,

  -- Spec §7 (v1.4): Swap and Offer toggles moved from Branch to Entity level.
  -- Available at every tier; the tier gates branch count and modules, not these.
  shift_swap_enabled                        boolean not null default false,
  shift_swap_requires_counterparty_approval boolean not null default true,
  shift_swap_requires_approver_approval     boolean not null default true,
  shift_offer_enabled                       boolean not null default false,
  shift_offer_initiator_mode                offer_initiator_mode not null default 'both',

  -- Spec §7: Shift Drop is a reserved slot, deliberately not built. The column
  -- exists so the toggle architecture is uniform; nothing reads it in V1.
  shift_drop_enabled      boolean not null default false,

  -- Session and security (Entity settings → Session & Security)
  mfa_required            boolean not null default false,
  session_timeout_minutes integer not null default 480,

  is_active               boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint entities_tds_rate_range
    check (default_tds_rate >= 0 and default_tds_rate <= 100),
  constraint entities_session_timeout_positive
    check (session_timeout_minutes > 0)
);

comment on table entities is
  'The tenant (spec §2). Holds legal identity, billing and Entity-wide toggles. Nothing operational lives at this level.';
comment on column entities.shiftdesk_company_id is
  'Platform-assigned tenant identifier shown in Organisation Master. Not the primary key, which is never shown to users.';
comment on column entities.shift_drop_enabled is
  'Reserved (spec §7). Shift Drop was folded into Leave Management in v1.3 and is not built in V1.';

create trigger set_updated_at before update on entities
  for each row execute function extensions.moddatetime (updated_at);


-- ---------------------------------------------------------------------------
-- Branches (locations)
-- ---------------------------------------------------------------------------

create table branches (
  id                   uuid primary key default gen_random_uuid(),
  entity_id            uuid not null references entities (id) on delete cascade,

  -- Spec §2 (v1.6): the name is split in two. Short name is for the top-bar
  -- selector and compact lists; full name is for reports and fee PDFs.
  short_name           text not null,
  full_name            text not null,

  -- Spec §2: the business identifier an admin types in (e.g. "567125"). Not
  -- system-generated, so it is not the primary key.
  branch_code          text,

  address              text,
  phone                text,
  email                citext,

  -- Spec §2: the admin's map pin. The same coordinates back the "Find on
  -- Google Maps" link and seed the check-in geofence, so there is one picker.
  latitude             numeric(10, 7),
  longitude            numeric(10, 7),

  -- Spec §8: late check-in alert, configured per branch, not per doctor.
  late_alert_threshold_minutes  integer,
  late_alert_occurrences        integer,

  -- Spec §8: the value new doctors at this branch start with. The live count
  -- is per doctor, per pay period.
  default_late_waiver_quota     integer not null default 0,

  -- Spec §11: default Casual Leave quota, overridable per doctor.
  default_casual_leave_quota    integer not null default 0,

  -- Spec §8: round-off bands are per branch. The explicit bands live in
  -- round_off_bands; this is the step size used to continue past the last band
  -- ("60+ min continues in further 30-min steps").
  round_off_step_minutes        integer not null default 30,

  -- Spec §6 (v1.5): schedule constraints, enforced when a shift is assigned.
  min_rest_minutes              integer,
  max_hours_per_day             numeric(4, 2),
  min_weekly_off_days           integer not null default 1,

  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint branches_code_unique_per_entity unique (entity_id, branch_code),
  constraint branches_latitude_range
    check (latitude is null or (latitude >= -90 and latitude <= 90)),
  constraint branches_longitude_range
    check (longitude is null or (longitude >= -180 and longitude <= 180)),
  constraint branches_round_off_step_positive
    check (round_off_step_minutes > 0),
  constraint branches_waiver_quota_non_negative
    check (default_late_waiver_quota >= 0),
  constraint branches_leave_quota_non_negative
    check (default_casual_leave_quota >= 0),
  constraint branches_min_weekly_off_range
    check (min_weekly_off_days >= 0 and min_weekly_off_days <= 7)
);

comment on table branches is
  'A location under an Entity (spec §2). Doctors, shifts, attendance and fee reports all belong to a Branch.';
comment on column branches.branch_code is
  'Admin-entered business identifier (spec §2), e.g. "567125". Free text, unique within the Entity.';

create trigger set_updated_at before update on branches
  for each row execute function extensions.moddatetime (updated_at);

create index branches_entity_id_idx on branches (entity_id);


-- ---------------------------------------------------------------------------
-- Check-in locations (spec §8)
-- ---------------------------------------------------------------------------
-- One or more permitted geofences per branch, each with its own radius. A
-- branch can have several because a clinic may span buildings.

create table branch_checkin_locations (
  id             uuid primary key default gen_random_uuid(),
  entity_id      uuid not null references entities (id) on delete cascade,
  branch_id      uuid not null references branches (id) on delete cascade,

  label          text not null,
  latitude       numeric(10, 7) not null,
  longitude      numeric(10, 7) not null,
  radius_metres  integer not null,

  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint branch_checkin_locations_latitude_range
    check (latitude >= -90 and latitude <= 90),
  constraint branch_checkin_locations_longitude_range
    check (longitude >= -180 and longitude <= 180),
  constraint branch_checkin_locations_radius_positive
    check (radius_metres > 0)
);

comment on table branch_checkin_locations is
  'Permitted self check-in geofences per branch (spec §8). Counter check-in is never geofenced.';

create trigger set_updated_at before update on branch_checkin_locations
  for each row execute function extensions.moddatetime (updated_at);

create index branch_checkin_locations_branch_id_idx on branch_checkin_locations (branch_id);
create index branch_checkin_locations_entity_id_idx on branch_checkin_locations (entity_id);


-- ---------------------------------------------------------------------------
-- Round-off bands (spec §8)
-- ---------------------------------------------------------------------------
-- Rows describe the explicit bands; anything past the last band continues in
-- `branches.round_off_step_minutes` steps. Check-in and check-out are two
-- independent sets, and their default boundaries are intentionally asymmetric
-- (check-in 0–20 / 21–50 / 51–59 vs check-out 0–19 / 20–49 / 50–59).
--
-- Round-off is anchored to the doctor's scheduled shift start/end for the day,
-- never to the wall clock.

create table round_off_bands (
  id              uuid primary key default gen_random_uuid(),
  entity_id       uuid not null references entities (id) on delete cascade,
  branch_id       uuid not null references branches (id) on delete cascade,

  kind            round_off_kind not null,

  -- Minutes late vs scheduled start (check-in) or past scheduled end (check-out).
  from_minutes    integer not null,
  to_minutes      integer not null,

  -- Minutes added to the scheduled time to produce the effective time.
  offset_minutes  integer not null,

  -- The free band. A late inside it is not a late at all, so it never consumes
  -- waiver quota (spec §8, Late Waiver Quota → "Applies to").
  is_grace_band   boolean not null default false,

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint round_off_bands_range_ordered check (to_minutes >= from_minutes),
  constraint round_off_bands_from_non_negative check (from_minutes >= 0),
  constraint round_off_bands_offset_non_negative check (offset_minutes >= 0),
  constraint round_off_bands_unique_start unique (branch_id, kind, from_minutes)
);

comment on table round_off_bands is
  'Per-branch round-off bands (spec §8). Two independent sets, keyed by kind; continuation past the last band uses branches.round_off_step_minutes.';
comment on column round_off_bands.is_grace_band is
  'The no-penalty band. Lates inside it never consume late waiver quota.';

create trigger set_updated_at before update on round_off_bands
  for each row execute function extensions.moddatetime (updated_at);

create index round_off_bands_branch_kind_idx on round_off_bands (branch_id, kind, from_minutes);
create index round_off_bands_entity_id_idx on round_off_bands (entity_id);
