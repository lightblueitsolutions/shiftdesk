-- Shift pay pop-up + organisation currency (Ibrahim, 10 Dec 2026).
--
-- When staff log an on-call doctor's check-in or check-out at the counter,
-- a pop-up shows what that shift is worth: hourly rate, scheduled hours,
-- any late deduction or overtime addition, and the total. It is computed
-- from the exact regular_minutes/ot_minutes/late_treatment columns
-- src/lib/timesheets/record.ts already writes (supabase/migrations/
-- 20261115081720_attendance.sql), and applies calculate_wage_period's own
-- (regular+ot minutes) x rate / 60 expression (20261115140000_
-- wage_calculation.sql) to the one shift instead of a month — there is no
-- second formula, so the pop-up can never disagree with payroll. TDS is
-- deducted right there too, using the same case expression
-- calculate_wage_period uses (20261210200000_tds_oncall_toggle.sql) —
-- never mentioned at all when it doesn't apply to this doctor.
--
-- Also adds entities.currency_code: the format every money amount in the
-- app is shown in (next to Time zone in Settings > Organisation). Defaults
-- to INR, so nothing already on screen changes today.

alter table entities
  add column currency_code text not null default 'INR'
    check (currency_code in ('INR', 'USD', 'GBP', 'EUR', 'AED', 'SAR', 'QAR', 'KWD', 'OMR', 'BHD'));

comment on column entities.currency_code is
  'ISO 4217 code every money amount in the app is formatted in (Settings > Organisation). Defaults to INR so nothing already shown changes.';

-- A narrower grant than wage.view: shows one shift's calculated pay in the
-- pop-up right after its check-in/out is saved, without opening the Wage
-- module, any doctor's rate, or payroll history. Pay is sensitive, and the
-- counter roles that trigger the pop-up (Branch Manager, Front Office)
-- otherwise have no reason to see wage data at all.
insert into permissions (code, module, label, description, sort_order) values
  ('wage.view_shift_pay', 'Wage & Fee', 'See a shift''s pay after logging attendance',
    'Shows the calculated pay for one shift in a pop-up right after its check-in/out is saved. Does not open the Wage module, any doctor''s rate, or payroll history — "View wage and fee data" already includes this.',
    72)
on conflict (code) do nothing;

-- Backfill: give it to every role that already does the counter logging
-- (so the pop-up appears for them from day one, which is the point of the
-- request) and to every role that already sees wage data (so Accounts
-- loses nothing and gains nothing new). Ibrahim can narrow a role from Role
-- Master afterwards same as any other permission.
insert into role_permissions (entity_id, role_id, permission_code)
select distinct rp.entity_id, rp.role_id, 'wage.view_shift_pay'
from role_permissions rp
where rp.permission_code in ('wage.view', 'wage.manage', 'timesheets.manage', 'timesheets.backdate', 'timesheets.edit')
on conflict do nothing;

-- Keep template roles in step for tenants provisioned from here on: Branch
-- Manager and Front Office (the two that do counter attendance) get the new
-- grant; Accounts is unaffected because wage.view/wage.manage already cover
-- the pop-up in application code.
create or replace function app.seed_template_roles(p_entity uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  v_role uuid;
begin
  for t in
    select * from (values
      ('Branch Manager', 'Runs a branch: roster, timesheets, leave and requests.',
        array['dashboard.view','dashboard.preview_doctor','branches.view','doctors.view','oncall.view','oncall.manage','schedule.view','schedule.self','schedule.manage','schedule.publish','schedule.edit_published','schedule.export','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','wage.view_shift_pay','leave.view','leave.approve','requests.view','requests.manage','feedback.view','feedback.create','reports.view','users.view']),
      ('Scheduler', 'Builds the roster; cannot publish it.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','oncall.view','schedule.view','schedule.self','schedule.manage','schedule.edit_published','schedule.export','requests.view','leave.view']),
      ('Front Office', 'Counter check-ins, timesheets and complaints.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','schedule.view','schedule.self','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','wage.view_shift_pay','feedback.view','feedback.create','leave.view']),
      ('Accounts', 'Wages, fees and reports.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','timesheets.view','wage.view','wage.manage','settings.wage.manage','reports.view']),
      ('Viewer', 'Read-only access to the main modules.',
        array['dashboard.view','dashboard.preview_doctor','branches.view','doctors.view','schedule.view','schedule.self','timesheets.view','leave.view','reports.view']),
      ('Doctor – Permanent', 'Given to permanent doctors who sign in. Their own schedule, leave and check-ins need no extra rights.',
        array[]::text[]),
      ('Doctor – On-call', 'Given to on-call doctors who sign in.',
        array[]::text[])
    ) as v(name, description, codes)
  loop
    insert into public.roles (entity_id, name, description, is_system)
    values (p_entity, t.name, t.description, true)
    on conflict (entity_id, name) do update set is_system = true, description = excluded.description
    returning id into v_role;

    insert into public.role_permissions (entity_id, role_id, permission_code)
    select p_entity, v_role, c from unnest(t.codes) c
    join public.permissions p on p.code = c
    on conflict do nothing;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: doctor_branch_rates read today needs wage.view, which the counter
-- roles above deliberately don't hold. The pop-up still reads the rate
-- through the caller's own RLS-scoped client (never the admin client — the
-- rate is money, and RLS stays the one place that decides who can see it),
-- so the new scoped permission has to be let in here too, branch-scoped
-- exactly like wage.view already is.
-- ---------------------------------------------------------------------------

alter policy doctor_branch_rates_select on doctor_branch_rates
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (((select app.has_permission('wage.view')) or (select app.has_permission('wage.view_shift_pay')))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );
