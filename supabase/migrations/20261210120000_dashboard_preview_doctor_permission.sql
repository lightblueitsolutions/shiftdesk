-- The dashboard's "Preview a doctor" dropdown (look through any one doctor's
-- own panels) was gated on doctors.view — the same right that just lists
-- doctors. That meant a role could not see the doctor list without also
-- being able to look through a doctor's own dashboard, and vice versa.
--
-- New dedicated permission, backfilled onto every role that currently holds
-- doctors.view so nobody loses what they can already see.

insert into permissions (code, module, label, description, sort_order) values
  ('dashboard.preview_doctor', 'Dashboard', 'Preview a doctor''s dashboard', 'Shows the "Preview a doctor" picker on the dashboard, to look through any one doctor''s own panels.', 11)
on conflict (code) do nothing;

insert into role_permissions (entity_id, role_id, permission_code)
select rp.entity_id, rp.role_id, 'dashboard.preview_doctor'
from role_permissions rp
where rp.permission_code = 'doctors.view'
on conflict do nothing;

-- Keep template roles in step, so a tenant provisioned after this migration
-- gets the same pairing without anyone ticking it by hand.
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
        array['dashboard.view','dashboard.preview_doctor','branches.view','doctors.view','oncall.view','oncall.manage','schedule.view','schedule.self','schedule.manage','schedule.publish','schedule.export','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','leave.view','leave.approve','requests.view','requests.manage','feedback.view','feedback.create','reports.view','users.view']),
      ('Scheduler', 'Builds the roster; cannot publish it.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','oncall.view','schedule.view','schedule.self','schedule.manage','schedule.export','requests.view','leave.view']),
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
