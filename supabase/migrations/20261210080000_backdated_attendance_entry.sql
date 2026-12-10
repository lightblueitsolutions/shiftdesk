-- Counter check-in/out for a typed time (Ibrahim, 10 Dec 2026): reception
-- often writes the time on paper and keys the whole day in that evening.
-- Today "Correct" already lets a manager type actual_in/actual_out for a
-- past day; this extends it to be offered for the live day too, and adds
-- what a typed-time entry needs that a live "now" tap doesn't.
--
-- The per-field audit trail already exists (app.audit_row, migration
-- 20261115190000) and fires on attendance_records like every other tenant
-- table: it already records who changed what, when, and the old and new
-- value, including who entered a shift's attendance first (the 'insert'
-- row) and every value it was changed to since. What's added here is only
-- what that generic trail can't infer on its own: whether a given actual
-- time was typed in after the fact rather than captured live, and why it
-- was changed. Both are ordinary columns, so both are already covered by
-- the existing trigger.

alter table attendance_records
  add column backdated boolean not null default false,
  add column change_reason text;

comment on column attendance_records.backdated is
  'True when actual_in_at/actual_out_at were typed in after the fact (the "Enter time" path) rather than captured at the moment of check-in/out. Shown on the timesheet entry; carried into the audit trail like any other field.';
comment on column attendance_records.change_reason is
  'Free-text reason given for the most recent correction. Overwritten on every record() call like the other columns, so its full history lives in audit_logs, not here.';

-- ---------------------------------------------------------------------------
-- Tenant-configurable limits (Ibrahim, 10 Dec 2026)
-- ---------------------------------------------------------------------------
-- Same shape as checkin_overdue_hours (migration 20261121120000): one
-- org-wide value, settable from Settings > Organisation > Attendance.
--
-- backdate_max_days bounds how many days in the past a typed entry may
-- date a shift's attendance. 0 means same day only.
--
-- checkin_window_minutes is how long after a shift's scheduled start the
-- *live* "Check in now" button stays available (Ibrahim's example: a 7:30
-- scheduled start with a 120-minute window closes the quick button at
-- 9:30). Past it, check-in still works, but only through "Enter time" —
-- which is always subject to backdate_max_days, trivially satisfied on the
-- shift's own day.

alter table entities
  add column backdate_max_days smallint not null default 2
    constraint entities_backdate_max_days_range check (backdate_max_days between 0 and 90),
  add column checkin_window_minutes smallint not null default 120
    constraint entities_checkin_window_minutes_range check (checkin_window_minutes between 5 and 1440);

comment on column entities.backdate_max_days is
  'How many days in the past a counter-entered (typed) check-in/out may date a shift. 0 = same day only. Spec addition, 10 Dec 2026.';
comment on column entities.checkin_window_minutes is
  'Minutes after a shift''s scheduled start that the live "Check in now" button stays offered. Past this, check-in still works through the typed "Enter time" path. Spec addition, 10 Dec 2026.';

-- ---------------------------------------------------------------------------
-- New permissions, split out of timesheets.manage
-- ---------------------------------------------------------------------------
-- timesheets.manage already covers the live "now" counter check-in/out.
-- These two let a clinic hand that out without also handing out the right
-- to type a time for an earlier moment, or to alter a time already on
-- record — both of which need the stricter review a typed, auditable entry
-- calls for.

insert into permissions (code, module, label, description, sort_order) values
  ('timesheets.backdate', 'Timesheets', 'Enter a typed check-in/out time',
    'The "Enter time" path — types an actual time instead of using "now". Still bounded by the tenant''s backdate-days limit.', 42),
  ('timesheets.edit', 'Timesheets', 'Change a check-in/out already on record',
    'Separate from recording one for the first time. Every change keeps a reason and an audit trail.', 43)
on conflict (code) do nothing;

-- Backfill: a role that already has timesheets.manage keeps doing
-- everything it could do before this migration.
insert into role_permissions (entity_id, role_id, permission_code)
select rp.entity_id, rp.role_id, c.code
from role_permissions rp
cross join (values ('timesheets.backdate'), ('timesheets.edit')) as c(code)
where rp.permission_code = 'timesheets.manage'
on conflict do nothing;

-- Keep template roles in step, so a tenant provisioned after this
-- migration gets the same pairing on Branch Manager and Front Office
-- without anyone ticking it by hand.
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
        array['dashboard.view','branches.view','doctors.view','oncall.view','oncall.manage','schedule.view','schedule.self','schedule.manage','schedule.publish','schedule.export','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','leave.view','leave.approve','requests.view','requests.manage','feedback.view','feedback.create','reports.view','users.view']),
      ('Scheduler', 'Builds the roster; cannot publish it.',
        array['dashboard.view','doctors.view','oncall.view','schedule.view','schedule.self','schedule.manage','schedule.export','requests.view','leave.view']),
      ('Front Office', 'Counter check-ins, timesheets and complaints.',
        array['dashboard.view','doctors.view','schedule.view','schedule.self','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','feedback.view','feedback.create','leave.view']),
      ('Accounts', 'Wages, fees and reports.',
        array['dashboard.view','doctors.view','timesheets.view','wage.view','wage.manage','settings.wage.manage','reports.view']),
      ('Viewer', 'Read-only access to the main modules.',
        array['dashboard.view','branches.view','doctors.view','schedule.view','schedule.self','timesheets.view','leave.view','reports.view']),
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
-- RLS: timesheets.backdate and timesheets.edit are independent grants
-- ---------------------------------------------------------------------------
-- Without this, a role holding only timesheets.backdate or timesheets.edit
-- (and not timesheets.manage) would pass the app-layer permission check in
-- the server action but still be refused by the database. The three
-- permissions are meant to be handed out separately, so the base
-- insert/update policy must accept any of them; which specific action a
-- holder may take (live check-in, typed entry, or editing an existing
-- value) is decided in the server action, not here.

drop policy attendance_records_insert on attendance_records;
create policy attendance_records_insert on attendance_records
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and (
      (doctor_id = (select app.current_doctor_id())
       and checkin_mode_used = 'self')
      or (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  );

drop policy attendance_records_update on attendance_records;
create policy attendance_records_update on attendance_records
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));
