-- Tenant self-provisioning: plan catalogue, per-tenant module grants, an
-- immutable subscription snapshot, and the one-time challenge rows behind the
-- hidden provisioning page.
--
-- Until now plans existed only as marketing copy (src/lib/site/content.ts) and
-- the app stored nothing but `entities.subscription_tier`. Ibrahim's brief
-- (2026-11-21) needs three things that copy can't give:
--
-- 1. Plan defaults read from the database, so changing which modules a plan
--    includes changes the next onboarding without a deploy.
-- 2. A tenant's own additions and removals stored on the tenant, so they
--    survive a later change to the plan's defaults.
-- 3. An immutable record of what was agreed at signup, including the rate
--    actually negotiated, which is NOT the plan's list price and must never
--    follow it.
--
-- Platform catalogue tables (modules, plans, plan_modules) carry no entity_id,
-- like `permissions` and `doctor_categories`. Tenant tables carry entity_id.


-- ---------------------------------------------------------------------------
-- Module catalogue
-- ---------------------------------------------------------------------------

create table platform_modules (
  key         text primary key,
  name        text not null,
  description text not null,
  sort_order  smallint not null,

  constraint platform_modules_key_format check (key ~ '^[a-z_]{3,40}$')
);

comment on table platform_modules is
  'The sellable modules a plan can include. Platform data: no entity_id.';

insert into platform_modules (key, name, description, sort_order) values
  ('scheduling',     'Scheduling',              'Shift templates, month calendar, publish, roster image and PDF.', 10),
  ('attendance',     'Attendance',              'Self check-in, counter check-in and timesheets.',                 20),
  ('leave',          'Leave Management',        'Leave requests with quotas and approvals.',                       30),
  ('shift_requests', 'Swaps & Open Shifts',     'Shift swaps, drops and open-shift offers.',                       40),
  ('regularisation', 'Regularisation',          'Missed punch corrections with two-step approval.',                50),
  ('wage',           'Payroll / Wage & Fee',    'Hourly wage and fee calculation, TDS, payslips, incentives.',     60),
  ('reports',        'Reports',                 'Attendance, leave, wage and roster reports.',                     70),
  ('custom_roles',   'Custom Roles',            'Custom roles with granular permissions.',                         80),
  ('feedback',       'Complaints & Reviews',    'Patient complaints and reviews against doctors.',                 90),
  ('activity_log',   'Activity Log',            'Field-level audit trail of every change.',                       100);


-- ---------------------------------------------------------------------------
-- Plans and their default modules
-- ---------------------------------------------------------------------------

create table plans (
  tier              subscription_tier primary key,
  name              text not null,
  -- Indicative list price shown on the provisioning page. Never copied onto a
  -- tenant: the agreed rate is typed in at onboarding and snapshotted.
  list_price_inr    numeric(10, 2),
  sort_order        smallint not null,
  updated_at        timestamptz not null default now()
);

comment on table plans is
  'Live plan definitions. Changing a plan affects future onboardings only; existing tenants keep their subscription snapshot.';

create trigger set_updated_at before update on plans
  for each row execute function extensions.moddatetime (updated_at);

insert into plans (tier, name, list_price_inr, sort_order) values
  ('desk',       'Desk',   1200, 10),
  ('ward',       'Ward',   3499, 20),
  ('campus',     'Campus', 7999, 30),
  ('enterprise', 'Custom', null, 40);

create table plan_modules (
  tier       subscription_tier not null references plans (tier) on delete cascade,
  module_key text not null references platform_modules (key) on delete cascade,
  primary key (tier, module_key)
);

comment on table plan_modules is
  'Default modules per plan. Read live at onboarding time.';

create index plan_modules_module_key_idx on plan_modules (module_key);

-- Mirrors the "Everything in X, plus" ladder on the public pricing page.
insert into plan_modules (tier, module_key)
select t.tier::subscription_tier, m.key
from (values
  ('desk',       array['scheduling', 'attendance', 'leave']),
  ('ward',       array['scheduling', 'attendance', 'leave', 'shift_requests', 'regularisation', 'wage', 'reports']),
  ('campus',     array['scheduling', 'attendance', 'leave', 'shift_requests', 'regularisation', 'wage', 'reports', 'custom_roles', 'feedback', 'activity_log']),
  ('enterprise', array['scheduling', 'attendance', 'leave', 'shift_requests', 'regularisation', 'wage', 'reports', 'custom_roles', 'feedback', 'activity_log'])
) as t(tier, keys)
cross join lateral unnest(t.keys) as m(key);


-- ---------------------------------------------------------------------------
-- Per-tenant module overrides
-- ---------------------------------------------------------------------------
-- Stored as deltas against the plan, not as a full list: an 'add' row keeps a
-- module from a higher plan granted, a 'remove' row keeps a default withheld,
-- whatever the plan definition later says. Effective modules =
-- plan_modules(tier) + adds - removes.

create type module_grant_kind as enum ('add', 'remove');

create table entity_module_grants (
  entity_id  uuid not null references entities (id) on delete cascade,
  module_key text not null references platform_modules (key) on delete restrict,
  kind       module_grant_kind not null,
  created_at timestamptz not null default now(),

  primary key (entity_id, module_key)
);

comment on table entity_module_grants is
  'Per-tenant custom module grants (add from a higher plan) and removals, kept apart from the plan so they survive plan changes.';


-- ---------------------------------------------------------------------------
-- Immutable subscription snapshot
-- ---------------------------------------------------------------------------

create table entity_subscription_snapshots (
  id                   uuid primary key default gen_random_uuid(),
  entity_id            uuid not null references entities (id) on delete restrict,

  tier                 subscription_tier not null,
  plan_name            text not null,
  plan_default_modules text[] not null,
  modules_added        text[] not null default '{}',
  modules_removed      text[] not null default '{}',
  modules_granted      text[] not null,
  agreed_monthly_rate_inr numeric(10, 2) not null,
  plan_list_price_inr  numeric(10, 2),
  onboarded_on         date not null,
  reason               text not null default 'onboarding',
  created_by_email     citext not null,
  created_at           timestamptz not null default now(),

  constraint entity_subscription_snapshots_rate_positive check (agreed_monthly_rate_inr >= 0),
  constraint entity_subscription_snapshots_has_modules check (cardinality(modules_granted) > 0)
);

comment on table entity_subscription_snapshots is
  'What was agreed with a tenant, frozen at the time: plan, modules, and the negotiated monthly rate. Source of truth for billing. Rows can never be updated or deleted.';

create index entity_subscription_snapshots_entity_idx
  on entity_subscription_snapshots (entity_id, created_at desc);

create or replace function app.forbid_snapshot_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Subscription snapshots are immutable' using errcode = '42501';
end;
$$;

create trigger entity_subscription_snapshots_immutable
  before update or delete on entity_subscription_snapshots
  for each row execute function app.forbid_snapshot_change();


-- ---------------------------------------------------------------------------
-- Provisioning challenges (OTP + passphrase gate)
-- ---------------------------------------------------------------------------
-- One row per attempt at the hidden provisioning page. Only hashes are kept:
-- the OTP and the browser's session token never sit in the database in clear.
-- service_role only — no policies, so authenticated/anon see nothing.

create table provisioning_challenges (
  id                     uuid primary key default gen_random_uuid(),
  email                  citext not null,
  otp_hash               text not null,
  session_hash           text,
  otp_attempts           smallint not null default 0,
  otp_verified_at        timestamptz,
  passphrase_verified_at timestamptz,
  burned_at              timestamptz,
  consumed_at            timestamptz,
  consumed_entity_id     uuid references entities (id) on delete set null,
  ip                     text,
  user_agent             text,
  expires_at             timestamptz not null,
  created_at             timestamptz not null default now()
);

comment on table provisioning_challenges is
  'One-time gate for the hidden tenant-provisioning page: email OTP, then passphrase. A wrong passphrase burns the row. service_role only.';

create index provisioning_challenges_created_idx on provisioning_challenges (created_at desc);
create index provisioning_challenges_session_idx on provisioning_challenges (session_hash) where session_hash is not null;


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table platform_modules enable row level security;
alter table plans enable row level security;
alter table plan_modules enable row level security;
alter table entity_module_grants enable row level security;
alter table entity_subscription_snapshots enable row level security;
alter table provisioning_challenges enable row level security;

create policy platform_modules_select on platform_modules for select to authenticated using (true);
create policy plans_select on plans for select to authenticated using (true);
create policy plan_modules_select on plan_modules for select to authenticated using (true);

create policy entity_module_grants_select on entity_module_grants
  for select to authenticated
  using ((select app.is_platform_admin()) or entity_id = (select app.current_entity_id()));

create policy entity_subscription_snapshots_select on entity_subscription_snapshots
  for select to authenticated
  using ((select app.is_platform_admin()) or entity_id = (select app.current_entity_id()));

revoke all on platform_modules, plans, plan_modules, entity_module_grants,
  entity_subscription_snapshots, provisioning_challenges from anon;
revoke insert, update, delete on platform_modules, plans, plan_modules,
  entity_module_grants, entity_subscription_snapshots from authenticated;
revoke all on provisioning_challenges from authenticated;


-- ---------------------------------------------------------------------------
-- One-transaction provisioning
-- ---------------------------------------------------------------------------
-- Entity, first branch, super-admin row, branch assignment, module deltas and
-- the snapshot land together or not at all. The Supabase Auth account is the
-- one thing Postgres can't create, so the caller makes it first and deletes it
-- if this raises.

create or replace function public.provision_tenant(
  p_legal_name        text,
  p_branch_full_name  text,
  p_branch_short_name text,
  p_admin_full_name   text,
  p_admin_email       text,
  p_admin_username    text,
  p_auth_user_id      uuid,
  p_tier              subscription_tier,
  p_modules           text[],
  p_agreed_rate       numeric,
  p_created_by_email  text
)
returns table (entity_id uuid, org_id bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity   uuid;
  v_org      bigint;
  v_branch   uuid;
  v_user     uuid;
  v_defaults text[];
  v_modules  text[];
  v_plan     public.plans%rowtype;
begin
  select * into v_plan from public.plans where tier = p_tier;
  if not found then
    raise exception 'Unknown plan %', p_tier;
  end if;

  select coalesce(array_agg(module_key order by module_key), '{}')
    into v_defaults
    from public.plan_modules where tier = p_tier;

  select coalesce(array_agg(distinct m order by m), '{}')
    into v_modules
    from unnest(p_modules) m;

  if cardinality(v_modules) = 0 then
    raise exception 'At least one module must be granted';
  end if;
  if exists (select 1 from unnest(v_modules) m where m not in (select key from public.platform_modules)) then
    raise exception 'Unknown module in grant list';
  end if;

  insert into public.entities (
    legal_name, shiftdesk_company_id, super_admin_email, subscription_tier,
    subscription_status, subscription_started_on
  ) values (
    p_legal_name, 'SD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    p_admin_email, p_tier, 'active', (now() at time zone 'Asia/Kolkata')::date
  )
  returning id, entities.org_id into v_entity, v_org;

  insert into public.branches (entity_id, full_name, short_name)
  values (v_entity, p_branch_full_name, p_branch_short_name)
  returning id into v_branch;

  insert into public.users (
    entity_id, auth_user_id, username, email, full_name,
    is_entity_admin, is_approver, must_change_password
  ) values (
    v_entity, p_auth_user_id, p_admin_username, p_admin_email, p_admin_full_name,
    true, false, true
  )
  returning id into v_user;

  insert into public.user_branches (entity_id, user_id, branch_id)
  values (v_entity, v_user, v_branch);

  insert into public.entity_module_grants (entity_id, module_key, kind)
  select v_entity, m, 'add'::public.module_grant_kind from unnest(v_modules) m where m <> all (v_defaults)
  union all
  select v_entity, d, 'remove'::public.module_grant_kind from unnest(v_defaults) d where d <> all (v_modules);

  insert into public.entity_subscription_snapshots (
    entity_id, tier, plan_name, plan_default_modules, modules_added, modules_removed,
    modules_granted, agreed_monthly_rate_inr, plan_list_price_inr, onboarded_on, created_by_email
  ) values (
    v_entity, p_tier, v_plan.name, v_defaults,
    coalesce((select array_agg(m order by m) from unnest(v_modules) m where m <> all (v_defaults)), '{}'),
    coalesce((select array_agg(d order by d) from unnest(v_defaults) d where d <> all (v_modules)), '{}'),
    v_modules, p_agreed_rate, v_plan.list_price_inr,
    (now() at time zone 'Asia/Kolkata')::date, p_created_by_email
  );

  return query select v_entity, v_org;
end;
$$;

comment on function public.provision_tenant is
  'Creates a tenant (entity, first branch, super admin, module grants, subscription snapshot) in one transaction. service_role only: called from the hidden provisioning page after OTP + passphrase.';

revoke all on function public.provision_tenant from public;
revoke all on function public.provision_tenant from anon, authenticated;
grant execute on function public.provision_tenant to service_role;
