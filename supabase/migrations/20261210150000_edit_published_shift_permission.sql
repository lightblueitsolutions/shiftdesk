-- Ibrahim, 10 Dec 2026: today, anyone holding schedule.manage can silently
-- change a shift (doctor, timing, branch, note) or remove it after it has
-- already been published and the doctor told — assignWorkingShift always
-- reverts the row to draft on save, with no permission check at all for
-- that specific case. He wants this gated as its own role access, and
-- (follow-up in the same thread) split the same way doctors.manage_oncall
-- splits doctors.manage: a scoped "on-call doctors only" grant plus a full
-- "every doctor" grant, either or both grantable per role.
--
-- A role can hold either, both, or neither:
--   schedule.edit_published          — edit/remove a published shift for any doctor
--   schedule.edit_published_oncall   — the same, but only for on-call doctors
-- Neither grants schedule.manage/schedule.publish by itself; they only lift
-- the extra published-shift gate once schedule.manage already applies.

insert into permissions (code, module, label, description, sort_order) values
  ('schedule.edit_published', 'Schedule', 'Edit a published shift (any doctor)',
    'Needed on top of "Assign and edit shifts" to change or remove a shift once it has been published and the doctor told. Without it (and without the on-call-only version below), a published shift cannot be changed or removed at all.', 35),
  ('schedule.edit_published_oncall', 'Schedule', 'Edit a published shift (on-call doctors only)',
    'Scoped version of "Edit a published shift" — on-call doctors only. A role can hold this, the full version, or both.', 36)
on conflict (code) do nothing;

-- Backfill: today's behaviour already lets anyone with schedule.manage touch
-- a published shift, so give the full (not scoped) grant to every role that
-- already holds schedule.manage or schedule.publish, so nobody loses
-- anything the moment this ships. Ibrahim can narrow a role to the on-call-
-- only grant afterwards from Role Master.
insert into role_permissions (entity_id, role_id, permission_code)
select distinct rp.entity_id, rp.role_id, 'schedule.edit_published'
from role_permissions rp
where rp.permission_code in ('schedule.manage', 'schedule.publish')
on conflict do nothing;

-- Keep template roles in step for tenants provisioned from here on: the two
-- template roles that get schedule.manage today (Branch Manager, Scheduler)
-- keep full published-shift edit rights; the rest are unaffected.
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
        array['dashboard.view','dashboard.preview_doctor','branches.view','doctors.view','oncall.view','oncall.manage','schedule.view','schedule.self','schedule.manage','schedule.publish','schedule.edit_published','schedule.export','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','leave.view','leave.approve','requests.view','requests.manage','feedback.view','feedback.create','reports.view','users.view']),
      ('Scheduler', 'Builds the roster; cannot publish it.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','oncall.view','schedule.view','schedule.self','schedule.manage','schedule.edit_published','schedule.export','requests.view','leave.view']),
      ('Front Office', 'Counter check-ins, timesheets and complaints.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','schedule.view','schedule.self','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','feedback.view','feedback.create','leave.view']),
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
-- RLS: the write policy already requires schedule.manage; now also require
-- the new permission (full, or scoped-and-matching) before touching a row
-- that is *already* published. Gated in USING only (the row's state going
-- into the write), never in WITH CHECK (the row's state coming out): that
-- keeps the draft -> published transition itself working for schedule.publish
-- holders exactly as before — this migration governs editing/removing a
-- published shift, not the act of publishing one.
-- ---------------------------------------------------------------------------

alter policy shifts_write on shifts
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (select app.has_permission('schedule.manage'))
      and (
        publish_status <> 'published'
        or (select app.has_permission('schedule.edit_published'))
        or (
          (select app.has_permission('schedule.edit_published_oncall'))
          and exists (select 1 from doctors d where d.id = shifts.doctor_id and d.category_code = 'on_call')
        )
      )
    )
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('schedule.manage')))
  );
