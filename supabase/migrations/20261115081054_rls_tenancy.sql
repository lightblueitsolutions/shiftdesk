-- ShiftDesk — RLS for the tenancy, RBAC and doctor tables
--
-- Spec §1 and §15 make Entity-level isolation the product's central technical
-- guarantee. The shape below is applied to every tenant table in the schema:
--
--   1. A platform admin may cross tenants.
--   2. Otherwise the row's entity_id must equal the caller's entity_id.
--   3. Within the tenant, access narrows by branch assignment and by the
--      module permission the caller's role grants.
--   4. Every write policy repeats the entity_id test in WITH CHECK, so a
--      caller can neither read another tenant's rows nor write rows into one.
--
-- Rule 4 is the one that is easy to forget and expensive to miss: a USING
-- clause alone stops a tenant reading across the boundary but still lets them
-- INSERT a row stamped with someone else's entity_id.
--
-- Scalar helpers are called as `(select app.f())` so Postgres hoists them into
-- an InitPlan and evaluates them once per statement rather than once per row.
-- app.user_branch_ids() returns an array, and `= any ((select f()))` would be
-- parsed as ANY over a sub-select — comparing uuid to uuid[] — so those calls
-- carry an explicit ::uuid[] cast to force the array-expression reading while
-- keeping the same single-evaluation benefit.

-- ---------------------------------------------------------------------------
-- Policy support function
-- ---------------------------------------------------------------------------
-- Needed because scoping doctors by branch requires reading doctor_branches,
-- whose own policy reads doctors. A SECURITY DEFINER helper breaks the cycle
-- that would otherwise make Postgres abort with infinite recursion.

create or replace function app.doctor_in_user_branches(doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.doctor_branches db
    join public.user_branches ub on ub.branch_id = db.branch_id
    join public.users u on u.id = ub.user_id
    where u.auth_user_id = auth.uid()
      and u.is_active
      and db.doctor_id = doctor_in_user_branches.doctor_id
  );
$$;

comment on function app.doctor_in_user_branches(uuid) is
  'True when the doctor is rostered at a branch the caller is assigned to. SECURITY DEFINER to avoid recursion between the doctors and doctor_branches policies.';

grant execute on function app.doctor_in_user_branches(uuid) to authenticated, service_role;


alter table entities                enable row level security;
alter table branches                enable row level security;
alter table branch_checkin_locations enable row level security;
alter table round_off_bands         enable row level security;
alter table roles                   enable row level security;
alter table role_permissions        enable row level security;
alter table users                   enable row level security;
alter table user_branches           enable row level security;
alter table doctors                 enable row level security;
alter table doctor_branches         enable row level security;
alter table doctor_branch_rates     enable row level security;


-- ---------------------------------------------------------------------------
-- entities
-- ---------------------------------------------------------------------------
-- Spec §15: tenants are provisioned manually by Light Blue. There is no
-- self-signup, so no tenant may create or delete an Entity — only the platform.

create policy entities_select on entities
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or id = (select app.current_entity_id())
  );

create policy entities_update on entities
  for update to authenticated
  using (
    (select app.is_platform_admin())
    or (id = (select app.current_entity_id())
        and (select app.has_permission('settings.organisation.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (id = (select app.current_entity_id())
        and (select app.has_permission('settings.organisation.manage')))
  );

create policy entities_insert on entities
  for insert to authenticated
  with check ((select app.is_platform_admin()));

create policy entities_delete on entities
  for delete to authenticated
  using ((select app.is_platform_admin()));


-- ---------------------------------------------------------------------------
-- branches
-- ---------------------------------------------------------------------------
-- Readable when the caller is assigned to the branch, or holds branches.view
-- (needed to render branch pickers for doctor and user assignment).

create policy branches_select on branches
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or id = any ((select app.user_branch_ids())::uuid[])
        or (select app.has_permission('branches.view'))
      )
    )
  );

create policy branches_write on branches
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('branches.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('branches.manage')))
  );


-- ---------------------------------------------------------------------------
-- branch_checkin_locations, round_off_bands
-- ---------------------------------------------------------------------------
-- Branch-level configuration. Readable by anyone who can see the branch,
-- because the check-in screen and the round-off engine both need it.

create policy branch_checkin_locations_select on branch_checkin_locations
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.can_access_branch(branch_id)))
  );

create policy branch_checkin_locations_write on branch_checkin_locations
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('branches.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('branches.manage')))
  );

create policy round_off_bands_select on round_off_bands
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.can_access_branch(branch_id)))
  );

create policy round_off_bands_write on round_off_bands
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.shift.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.shift.manage')))
  );


-- ---------------------------------------------------------------------------
-- roles, role_permissions
-- ---------------------------------------------------------------------------
-- Readable by every member of the Entity: the app needs the caller's own role
-- and permission set to render navigation, and role names are not sensitive
-- within a tenant. Writable only with roles.manage.

create policy roles_select on roles
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or entity_id = (select app.current_entity_id())
  );

create policy roles_write on roles
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('roles.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('roles.manage')))
  );

create policy role_permissions_select on role_permissions
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or entity_id = (select app.current_entity_id())
  );

create policy role_permissions_write on role_permissions
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('roles.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('roles.manage')))
  );


-- ---------------------------------------------------------------------------
-- users, user_branches
-- ---------------------------------------------------------------------------
-- Every caller can always read their own row; that is how the app resolves the
-- signed-in identity. Seeing colleagues requires users.view.

create policy users_select on users
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        id = (select app.current_user_id())
        or (select app.is_entity_admin())
        or (select app.has_permission('users.view'))
      )
    )
  );

create policy users_write on users
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('users.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('users.manage')))
  );

create policy user_branches_select on user_branches
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        user_id = (select app.current_user_id())
        or (select app.is_entity_admin())
        or (select app.has_permission('users.view'))
      )
    )
  );

create policy user_branches_write on user_branches
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('users.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('users.manage')))
  );


-- ---------------------------------------------------------------------------
-- doctors, doctor_branches
-- ---------------------------------------------------------------------------
-- A doctor always sees their own record (the Doctor Portal, spec §10). Staff
-- see doctors rostered at a branch they are assigned to — spec §2 scopes
-- access by branch assignment, so HR at one branch does not see another's.

create policy doctors_select on doctors
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('doctors.view'))
            and (select app.doctor_in_user_branches(id)))
      )
    )
  );

create policy doctors_write on doctors
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('doctors.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('doctors.manage')))
  );

create policy doctor_branches_select on doctor_branches
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('doctors.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );

create policy doctor_branches_write on doctor_branches
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('doctors.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('doctors.manage')))
  );


-- ---------------------------------------------------------------------------
-- doctor_branch_rates
-- ---------------------------------------------------------------------------
-- Pay data. Read needs wage.view and branch assignment; a doctor may read
-- their own rates, since spec §10 gives them their fee statements. Writes are
-- gated on the Wage Master permission, not the general doctor permission.

create policy doctor_branch_rates_select on doctor_branch_rates
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('wage.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );

create policy doctor_branch_rates_write on doctor_branch_rates
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.wage.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.wage.manage')))
  );
