-- Ibrahim, 12 Dec 2026: the AI connector (/api/mcp, PR #137) needs two
-- controls a tenant can set itself:
--   * entities.mcp_enabled — the whole organisation on or off;
--   * permission mcp.use ("MCP") — which roles may connect an AI app.
-- Both default ON: every existing role gets mcp.use, every new tenant's
-- template roles get it, and a new organisation starts enabled. A tenant
-- narrows it from Role Master or Settings. The AI still only ever acts as
-- the connected login, under the same RLS, so this gate adds no reach.

alter table entities add column if not exists mcp_enabled boolean not null default true;

insert into permissions (code, module, label, description, sort_order) values
  ('mcp.use', 'MCP', 'MCP',
    'Connect an AI app (Claude, ChatGPT and others) to this login through MCP. The AI can only see what this role can see.', 10)
on conflict (code) do nothing;

insert into role_permissions (entity_id, role_id, permission_code)
select r.entity_id, r.id, 'mcp.use'
from roles r
on conflict do nothing;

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
        array['dashboard.view','dashboard.preview_doctor','branches.view','doctors.view','oncall.view','oncall.manage','schedule.view','schedule.self','schedule.manage','schedule.publish','schedule.edit_published','schedule.export','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','wage.view_shift_pay','leave.view','leave.approve','requests.view','requests.manage','feedback.view','feedback.create','reports.view','users.view','mcp.use']),
      ('Scheduler', 'Builds the roster; cannot publish it.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','oncall.view','schedule.view','schedule.self','schedule.manage','schedule.edit_published','schedule.export','requests.view','leave.view','mcp.use']),
      ('Front Office', 'Counter check-ins, timesheets and complaints.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','schedule.view','schedule.self','timesheets.view','timesheets.manage','timesheets.backdate','timesheets.edit','wage.view_shift_pay','feedback.view','feedback.create','leave.view','mcp.use']),
      ('Accounts', 'Wages, fees and reports.',
        array['dashboard.view','dashboard.preview_doctor','doctors.view','timesheets.view','wage.view','wage.manage','settings.wage.manage','reports.view','mcp.use']),
      ('Viewer', 'Read-only access to the main modules.',
        array['dashboard.view','dashboard.preview_doctor','branches.view','doctors.view','schedule.view','schedule.self','timesheets.view','leave.view','reports.view','mcp.use']),
      ('Doctor – Permanent', 'Given to permanent doctors who sign in. Their own schedule, leave and check-ins need no extra rights.',
        array['mcp.use']),
      ('Doctor – On-call', 'Given to on-call doctors who sign in.',
        array['mcp.use'])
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
