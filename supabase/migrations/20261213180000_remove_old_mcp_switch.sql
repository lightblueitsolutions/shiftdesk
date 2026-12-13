-- Removes the first MCP on/off switch (PR #139, never merged), which was
-- applied to production by hand on 12 Dec 2026 before PR #158 replaced it
-- with the LBIT v6.1 §22 switches (entities.ai_assistant_on, roles.ai_assistant,
-- users.ai_access_on). Left in place it shows a stray "MCP" permission, ticked
-- for every role, in Role Master, and seeds it into every new organisation's
-- template roles. Nothing reads it.
--
-- Safe to run where PR #139's change was never applied (a fresh database):
-- every step is a no-op there.

-- 1. Template roles go back to their definition before PR #139
--    (20261210210000_shift_pay_preview.sql), without mcp.use.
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

-- 2. The grants, then the permission itself.
delete from public.role_permissions where permission_code = 'mcp.use';
delete from public.permissions where code = 'mcp.use';

-- 3. The organisation switch.
alter table public.entities drop column if exists mcp_enabled;
