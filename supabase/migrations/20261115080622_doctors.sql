-- ShiftDesk — Doctors
--
-- A doctor is NOT a kind of user. Spec §3 makes On-Call doctors "records only"
-- with no ShiftDesk login, so `doctors.user_id` is nullable and a Permanent
-- doctor is a doctor row plus a users row. Modelling doctors as a profile table
-- hanging off users would make the On-Call pool unrepresentable.
--
-- Spec §2 (v1.4) also reverses the earlier flat-rate rule: an hourly rate
-- belongs to a (doctor, branch) pair, not to the doctor. Rates are kept as
-- dated history so that regenerating an earlier month's fee report uses the
-- rate that was in force then, not today's.
--
-- RLS is applied in 20261115000700_rls_tenancy.sql.

create extension if not exists btree_gist with schema extensions;


-- ---------------------------------------------------------------------------
-- Doctors
-- ---------------------------------------------------------------------------

create table doctors (
  id                        uuid primary key default gen_random_uuid(),
  entity_id                 uuid not null references entities (id) on delete cascade,

  -- Null for On-Call doctors, who have no login (spec §3) and no portal
  -- access (spec §10). Enforced against the category by the trigger below.
  user_id                   uuid unique,

  category_code             text not null references doctor_categories (code),

  full_name                 text not null,

  -- Spec §5 profile fields.
  council_name              text,
  registration_number       text,
  -- Spec §5 (v1.2): mobile is mandatory and backs the click-to-WhatsApp link.
  mobile                    text not null,
  -- Spec §5 (v1.2): email is optional, no longer mandatory.
  email                     citext,

  -- Spec §3 (v1.6): mandatory for Permanent doctors, absent for On-Call who
  -- float across branches by design. Drives the Reporting Manager default and
  -- branch-grouped reporting; it does NOT constrain where they can work and it
  -- does NOT affect pay, which resolves per the shift's own branch.
  home_branch_id            uuid,

  -- Spec §4 (v1.3): separate from Approver. Governs escalation and controls
  -- complaint/review visibility, not request approvals. Defaults to the Branch
  -- Manager of the Home Branch, overridable per doctor.
  reporting_manager_user_id uuid,

  -- Spec §8: a doctor is always on exactly one mode. On-Call doctors are
  -- always 'counter'; enforced against the category by the trigger below.
  checkin_mode              checkin_mode not null default 'counter',

  -- Spec §3 (v1.4): when false the whole wage/fee engine skips this doctor —
  -- no TDS, no fee report line, no YTD entry. Scheduling and attendance are
  -- unaffected.
  wage_calc_enabled         boolean not null default true,

  -- Spec §9: per-doctor override of the Entity TDS rate, for a lower-deduction
  -- certificate or a missing PAN. Null means use the Entity default.
  tds_rate_override         numeric(5, 2),

  -- Spec §8: live count for the current pay period, seeded from the Home
  -- Branch default when the doctor is created. Resets monthly.
  late_waiver_quota         integer not null default 0,

  -- Spec §11: same pattern as the waiver quota above — seeded from the branch
  -- default, then owned per doctor.
  casual_leave_quota        integer not null default 0,

  -- Spec §2: leave auto-approve is a per-doctor setting, not branch-wide. An
  -- over-quota Casual Leave request bypasses this and always needs sign-off
  -- (spec §11).
  leave_auto_approve        boolean not null default false,

  -- Spec §5: On-Call availability, used by the two-list backfill view.
  availability              availability_window,
  -- Spec §5: the profile stays visible after this date, it just stops matching.
  available_till            date,

  is_active                 boolean not null default true,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),

  constraint doctors_id_entity_unique unique (entity_id, id),
  constraint doctors_tds_override_range
    check (tds_rate_override is null
           or (tds_rate_override >= 0 and tds_rate_override <= 100)),
  constraint doctors_late_waiver_quota_non_negative check (late_waiver_quota >= 0),
  constraint doctors_casual_leave_quota_non_negative check (casual_leave_quota >= 0),

  constraint doctors_user_fkey
    foreign key (entity_id, user_id) references users (entity_id, id) on delete set null,
  constraint doctors_home_branch_fkey
    foreign key (entity_id, home_branch_id) references branches (entity_id, id) on delete set null,
  constraint doctors_reporting_manager_fkey
    foreign key (entity_id, reporting_manager_user_id) references users (entity_id, id) on delete set null
);

comment on table doctors is
  'A doctor record. Permanent doctors also have a users row; On-Call doctors do not (spec §3), so user_id is nullable.';
comment on column doctors.home_branch_id is
  'Spec §3 (v1.6). Mandatory for Permanent doctors. Seeds the Reporting Manager default; never affects pay rate.';
comment on column doctors.wage_calc_enabled is
  'Spec §3 (v1.4). False excludes the doctor from the entire wage/fee engine without affecting scheduling or attendance.';

create trigger set_updated_at before update on doctors
  for each row execute function extensions.moddatetime (updated_at);

create index doctors_entity_id_idx on doctors (entity_id);
create index doctors_user_id_idx on doctors (user_id);
create index doctors_home_branch_id_idx on doctors (home_branch_id);
create index doctors_category_code_idx on doctors (category_code);


-- ---------------------------------------------------------------------------
-- Category invariants
-- ---------------------------------------------------------------------------
-- These rules come from the doctor category, which lives in another table, so
-- a CHECK constraint cannot express them. A trigger keeps them in the database
-- rather than trusting every future code path to remember them.

create or replace function app.validate_doctor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  category public.doctor_categories;
begin
  select * into category
  from public.doctor_categories
  where code = new.category_code;

  if category.requires_home_branch and new.home_branch_id is null then
    raise exception
      'Doctor category "%" requires a Home Branch (spec section 3)', category.name
      using errcode = 'check_violation';
  end if;

  if not category.can_have_login and new.user_id is not null then
    raise exception
      'Doctor category "%" cannot have a ShiftDesk login (spec section 3)', category.name
      using errcode = 'check_violation';
  end if;

  if not category.allows_self_checkin and new.checkin_mode = 'self' then
    raise exception
      'Doctor category "%" must use Counter Check-in (spec section 8)', category.name
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

comment on function app.validate_doctor() is
  'Enforces the per-category rules in spec §3 and §8: Home Branch requirement, login eligibility and check-in mode.';

create trigger validate_doctor
  before insert or update of category_code, home_branch_id, user_id, checkin_mode
  on doctors
  for each row execute function app.validate_doctor();


-- ---------------------------------------------------------------------------
-- Branch assignment (spec §2)
-- ---------------------------------------------------------------------------

create table doctor_branches (
  entity_id  uuid not null,
  doctor_id  uuid not null,
  branch_id  uuid not null,
  created_at timestamptz not null default now(),

  primary key (doctor_id, branch_id),

  constraint doctor_branches_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint doctor_branches_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete cascade
);

comment on table doctor_branches is
  'Which Branches a doctor may be rostered at (spec §2). A doctor can work several.';

create index doctor_branches_entity_id_idx on doctor_branches (entity_id);
create index doctor_branches_branch_id_idx on doctor_branches (branch_id);


-- ---------------------------------------------------------------------------
-- Hourly rate per doctor × branch (spec §2 v1.4, §9)
-- ---------------------------------------------------------------------------
-- Dated history rather than a single current value, because a fee report for a
-- past month has to be reproducible: regenerating March must use March's rate.
-- The exclusion constraint makes overlapping periods impossible, so a rate
-- lookup for any given shift date can only ever return one row.

create table doctor_branch_rates (
  id             uuid primary key default gen_random_uuid(),
  entity_id      uuid not null,
  doctor_id      uuid not null,
  branch_id      uuid not null,

  hourly_rate    numeric(10, 2) not null,

  effective_from date not null,
  -- Null means open-ended: this is the rate in force now.
  effective_to   date,

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint doctor_branch_rates_rate_non_negative check (hourly_rate >= 0),
  constraint doctor_branch_rates_period_ordered
    check (effective_to is null or effective_to >= effective_from),

  constraint doctor_branch_rates_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint doctor_branch_rates_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete cascade,

  constraint doctor_branch_rates_no_overlap
    exclude using gist (
      doctor_id with =,
      branch_id with =,
      daterange(effective_from, effective_to, '[]') with &&
    )
);

comment on table doctor_branch_rates is
  'Hourly rate per (doctor, branch) pair with dated history (spec §2 v1.4, §9). Overlapping periods are rejected, so a rate lookup is always unambiguous.';

create trigger set_updated_at before update on doctor_branch_rates
  for each row execute function extensions.moddatetime (updated_at);

create index doctor_branch_rates_entity_id_idx on doctor_branch_rates (entity_id);
create index doctor_branch_rates_lookup_idx
  on doctor_branch_rates (doctor_id, branch_id, effective_from desc);
