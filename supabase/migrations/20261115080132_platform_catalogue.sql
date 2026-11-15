-- ShiftDesk — Platform catalogue
--
-- Reference data owned by Light Blue IT Solutions, not by any tenant. These are
-- the only tables in the schema without an `entity_id`: every Entity reads the
-- same rows, and only a platform admin can change them.
--
-- Spec §11 is explicit that leave type names are platform-wide and have no
-- Entity-facing settings UI. Spec §3 asks for doctor categories to be
-- extensible, so category behaviour is data here rather than hardcoded
-- branches in application code.

-- ---------------------------------------------------------------------------
-- Platform administrators (Light Blue staff)
-- ---------------------------------------------------------------------------

create table platform_admins (
  id            uuid primary key default gen_random_uuid(),
  auth_user_id  uuid not null unique references auth.users (id) on delete cascade,
  full_name     text not null,
  email         citext not null unique,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table platform_admins is
  'Light Blue IT Solutions staff who provision tenants (spec §15). Sits above all Entities and bypasses tenant isolation.';

create trigger set_updated_at before update on platform_admins
  for each row execute function extensions.moddatetime (updated_at);


-- The one helper function that can be defined this early: it depends only on
-- the table above. SECURITY DEFINER so that the function itself is not subject
-- to the RLS policy it is used to evaluate, which would recurse.
create or replace function app.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.auth_user_id = auth.uid()
      and pa.is_active
  );
$$;

comment on function app.is_platform_admin() is
  'True when the caller is active Light Blue platform staff. Used to grant cross-tenant access in RLS policies.';

grant execute on function app.is_platform_admin() to authenticated, service_role;


-- ---------------------------------------------------------------------------
-- Permission catalogue (spec §4)
-- ---------------------------------------------------------------------------
-- Roles are created by each clinic admin, but the set of permissions they can
-- pick from is fixed by the platform. Keyed by a stable text code so that
-- application checks read `has_permission('schedule.manage')` rather than
-- carrying a UUID.

create table permissions (
  code        text primary key,
  module      text not null,
  label       text not null,
  description text,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

comment on table permissions is
  'Fixed catalogue of module permissions a custom role can be granted (spec §4). Platform-owned.';


-- ---------------------------------------------------------------------------
-- Doctor categories (spec §3)
-- ---------------------------------------------------------------------------
-- Every behavioural difference between Permanent and On-Call lives here as a
-- column, so adding a category later (a salaried Section 192 doctor, a visiting
-- consultant) is an INSERT rather than a migration plus scattered code changes.

create table doctor_categories (
  code                 text primary key,
  name                 text not null,
  description          text,

  -- Spec §3: On-Call doctors have no ShiftDesk login; they are records only.
  can_have_login       boolean not null default true,
  -- Spec §8: On-Call doctors are always Counter Check-in.
  allows_self_checkin  boolean not null default true,
  -- Spec §3 (v1.6): mandatory Home Branch for Permanent doctors only.
  requires_home_branch boolean not null default false,
  -- Spec §6: only categories with a weekly template get generated schedules.
  has_shift_template   boolean not null default true,
  -- Spec §7: Swap is Permanent-to-Permanent; Offer is Permanent only.
  eligible_for_swap    boolean not null default false,
  eligible_for_offer   boolean not null default false,
  -- Spec §10: On-Call doctors have no portal access.
  has_portal_access    boolean not null default true,

  -- Spec §9: each category carries its own TDS rule. V1 is 194J only.
  tds_section          text not null,
  default_tds_rate     numeric(5, 2) not null,

  sort_order           integer not null default 0,
  is_active            boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint doctor_categories_tds_rate_range
    check (default_tds_rate >= 0 and default_tds_rate <= 100)
);

comment on table doctor_categories is
  'Doctor category behaviour as data (spec §3). Permanent and On-Call are seeded; new categories need no migration.';

create trigger set_updated_at before update on doctor_categories
  for each row execute function extensions.moddatetime (updated_at);


-- ---------------------------------------------------------------------------
-- Leave types (spec §11)
-- ---------------------------------------------------------------------------
-- Names are fixed platform-wide and changed only by Light Blue, directly in the
-- database. There is deliberately no Entity-facing settings screen for this.

create table leave_types (
  code                text primary key,
  name                text not null,
  description         text,

  -- All doctors are on professional fee with no leave entitlement (spec §11),
  -- so both seeded types are unpaid. The column exists because a future
  -- salaried category would need a paid type.
  is_paid             boolean not null default false,

  -- Casual Leave is quota-capped per month; Emergency Leave is not.
  has_quota           boolean not null default false,
  -- Casual: filed at least 2 days before the earliest date in the request.
  min_notice_days     integer not null default 0,
  -- Emergency: may be filed on the day, or after the shift date.
  allows_retroactive  boolean not null default false,

  sort_order          integer not null default 0,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint leave_types_min_notice_non_negative check (min_notice_days >= 0)
);

comment on table leave_types is
  'Platform-wide leave types (spec §11). Deliberately has no entity_id: names are set by Light Blue, not per tenant.';

create trigger set_updated_at before update on leave_types
  for each row execute function extensions.moddatetime (updated_at);


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
-- The catalogue tables are world-readable to signed-in users because the app
-- needs them to render any form. Writes are platform-admin only.

alter table platform_admins   enable row level security;
alter table permissions       enable row level security;
alter table doctor_categories enable row level security;
alter table leave_types       enable row level security;

-- platform_admins: visible only to platform staff themselves.
create policy platform_admins_read on platform_admins
  for select to authenticated
  using ((select app.is_platform_admin()));

create policy platform_admins_write on platform_admins
  for all to authenticated
  using ((select app.is_platform_admin()))
  with check ((select app.is_platform_admin()));

-- Catalogue: read for every signed-in user, write for platform staff.
create policy permissions_read on permissions
  for select to authenticated using (true);

create policy permissions_write on permissions
  for all to authenticated
  using ((select app.is_platform_admin()))
  with check ((select app.is_platform_admin()));

create policy doctor_categories_read on doctor_categories
  for select to authenticated using (true);

create policy doctor_categories_write on doctor_categories
  for all to authenticated
  using ((select app.is_platform_admin()))
  with check ((select app.is_platform_admin()));

create policy leave_types_read on leave_types
  for select to authenticated using (true);

create policy leave_types_write on leave_types
  for all to authenticated
  using ((select app.is_platform_admin()))
  with check ((select app.is_platform_admin()));
