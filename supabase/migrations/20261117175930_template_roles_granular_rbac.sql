-- Ibrahim's 17 Nov 2026 asks, part 2: finer-grained permissions (separate
-- Delete and View rights), and locked template roles every tenant gets.

-- New permissions. Deleting used to ride on "manage"; it is now its own right.
insert into permissions (code, module, label, description) values
  ('branches.delete', 'Branches',      'Delete branches', null),
  ('doctors.delete',  'Doctors',       'Delete doctors', null),
  ('users.delete',    'Users & Roles', 'Delete users', null),
  ('roles.view',      'Users & Roles', 'View roles', null),
  ('roles.delete',    'Users & Roles', 'Delete roles', null)
on conflict (code) do nothing;

-- Whoever could manage something keeps the matching new right.
insert into role_permissions (entity_id, role_id, permission_code)
select rp.entity_id, rp.role_id, m.new_code
from role_permissions rp
join (values
  ('branches.manage', 'branches.delete'),
  ('doctors.manage',  'doctors.delete'),
  ('users.manage',    'users.delete'),
  ('roles.manage',    'roles.view'),
  ('roles.manage',    'roles.delete')
) as m(old_code, new_code) on m.old_code = rp.permission_code
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Template roles
-- ---------------------------------------------------------------------------
-- Built-in (is_system) roles are templates: usable as they are, or copied into
-- an editable role. Tenants cannot change or delete them.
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
        array['dashboard.view','branches.view','doctors.view','oncall.view','oncall.manage','schedule.view','schedule.manage','schedule.publish','schedule.export','timesheets.view','timesheets.manage','leave.view','leave.approve','requests.view','requests.manage','feedback.view','feedback.create','reports.view','users.view']),
      ('Scheduler', 'Builds the roster; cannot publish it.',
        array['dashboard.view','doctors.view','oncall.view','schedule.view','schedule.manage','schedule.export','requests.view','leave.view']),
      ('Front Office', 'Counter check-ins, timesheets and complaints.',
        array['dashboard.view','doctors.view','schedule.view','timesheets.view','timesheets.manage','feedback.view','feedback.create','leave.view']),
      ('Accounts', 'Wages, fees and reports.',
        array['dashboard.view','doctors.view','timesheets.view','wage.view','wage.manage','settings.wage.manage','reports.view']),
      ('Viewer', 'Read-only access to the main modules.',
        array['dashboard.view','branches.view','doctors.view','schedule.view','timesheets.view','leave.view','reports.view']),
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

revoke all on function app.seed_template_roles(uuid) from public, anon, authenticated;

select app.seed_template_roles(id) from entities;

create or replace function app.seed_template_roles_on_entity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.seed_template_roles(new.id);
  return new;
end;
$$;

create trigger seed_template_roles after insert on entities
  for each row execute function app.seed_template_roles_on_entity();

-- Tenants cannot edit, rename, create or delete built-in roles, or change
-- their permissions. Migrations and the platform (no auth.uid, or a platform
-- admin) still can, so new permissions can be added to them later.
create or replace function app.guard_system_role()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_system boolean;
begin
  if auth.uid() is null or (select app.is_platform_admin()) then
    return coalesce(new, old);
  end if;
  if tg_table_name = 'roles' then
    if (tg_op in ('UPDATE', 'DELETE') and old.is_system) or (tg_op in ('INSERT', 'UPDATE') and new.is_system) then
      raise exception 'Built-in template roles cannot be changed. Copy it to make your own version.' using errcode = '42501';
    end if;
  else
    select r.is_system into v_system from public.roles r where r.id = coalesce(new.role_id, old.role_id);
    if v_system then
      raise exception 'Built-in template roles cannot be changed. Copy it to make your own version.' using errcode = '42501';
    end if;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger roles_guard_system before insert or update or delete on roles
  for each row execute function app.guard_system_role();
create trigger role_permissions_guard_system before insert or update or delete on role_permissions
  for each row execute function app.guard_system_role();
