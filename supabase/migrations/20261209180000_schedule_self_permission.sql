-- "My Schedule" in the nav should show for a doctor login, or for a non-doctor
-- login whose role has been explicitly given the right to see it — not for
-- anyone who merely has "View the schedule" (the staff roster-view right,
-- which happens to also cover this today but means something else).
--
-- New dedicated permission, backfilled onto every role that currently holds
-- schedule.view so nobody loses what they can already see.

insert into permissions (code, module, label, description, sort_order) values
  ('schedule.self', 'Schedule', 'See own schedule', 'Shows "My Schedule" in the nav for a non-doctor login. Doctors always have it.', 34)
on conflict (code) do nothing;

insert into role_permissions (entity_id, role_id, permission_code)
select rp.entity_id, rp.role_id, 'schedule.self'
from role_permissions rp
where rp.permission_code = 'schedule.view'
on conflict do nothing;

-- Keep template roles in step, so a tenant created after this migration gets
-- the same pairing without anyone having to tick it by hand.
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
        array['dashboard.view','branches.view','doctors.view','oncall.view','oncall.manage','schedule.view','schedule.self','schedule.manage','schedule.publish','schedule.export','timesheets.view','timesheets.manage','leave.view','leave.approve','requests.view','requests.manage','feedback.view','feedback.create','reports.view','users.view']),
      ('Scheduler', 'Builds the roster; cannot publish it.',
        array['dashboard.view','doctors.view','oncall.view','schedule.view','schedule.self','schedule.manage','schedule.export','requests.view','leave.view']),
      ('Front Office', 'Counter check-ins, timesheets and complaints.',
        array['dashboard.view','doctors.view','schedule.view','schedule.self','timesheets.view','timesheets.manage','feedback.view','feedback.create','leave.view']),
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
