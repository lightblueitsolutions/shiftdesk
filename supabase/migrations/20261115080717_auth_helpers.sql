-- ShiftDesk — Tenant authorisation helpers
--
-- Every RLS policy in the schema is built from these functions. They are the
-- single place that answers "who is calling, which tenant are they in, what
-- may they see" — so tenant isolation is defined once rather than re-derived
-- in a hundred policy expressions.
--
-- Three properties matter and all three are deliberate:
--
--   SECURITY DEFINER  The functions read `users` and `doctors`, which are
--                     themselves protected by RLS. Without DEFINER, evaluating
--                     a policy on `users` would call a function that reads
--                     `users`, which would evaluate the policy again, and
--                     Postgres would abort with infinite recursion.
--
--   STABLE            Lets the planner call the function once per statement
--                     instead of once per row. Policies additionally wrap each
--                     call as `(select app.f())`, which Postgres hoists into an
--                     InitPlan — the documented way to stop RLS helpers from
--                     turning a scan into N function calls.
--
--   set search_path   A SECURITY DEFINER function with a mutable search_path is
--                     a privilege-escalation hole: anyone who can create a
--                     table could shadow `public.users`. Pinned to '' so every
--                     reference below is schema-qualified.
--
-- Platform admins (Light Blue staff) have no `users` row, so these return null
-- or empty for them. Policies grant their cross-tenant access separately via
-- app.is_platform_admin().

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

create or replace function app.current_user_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from public.users u
  where u.auth_user_id = auth.uid()
    and u.is_active;
$$;

comment on function app.current_user_id() is
  'The public.users id of the caller, or null when the caller has no active user row (platform admins, unprovisioned logins).';


create or replace function app.current_entity_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.entity_id
  from public.users u
  where u.auth_user_id = auth.uid()
    and u.is_active;
$$;

comment on function app.current_entity_id() is
  'The tenant the caller belongs to. The value every tenant-table policy filters on.';


create or replace function app.current_doctor_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.id
  from public.doctors d
  join public.users u on u.id = d.user_id
  where u.auth_user_id = auth.uid()
    and u.is_active
    and d.is_active;
$$;

comment on function app.current_doctor_id() is
  'The doctor row for the caller, or null when the caller is staff. Lets policies narrow the Doctor Portal to a doctor''s own records.';


-- ---------------------------------------------------------------------------
-- Designations
-- ---------------------------------------------------------------------------

create or replace function app.is_entity_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.is_entity_admin
     from public.users u
     where u.auth_user_id = auth.uid()
       and u.is_active),
    false
  );
$$;

comment on function app.is_entity_admin() is
  'Spec §2. The Entity Super Admin sees and manages every Branch under their Entity, regardless of branch assignment.';


create or replace function app.is_approver()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select u.is_approver
     from public.users u
     where u.auth_user_id = auth.uid()
       and u.is_active),
    false
  );
$$;

comment on function app.is_approver() is
  'Spec §4. Approver is a designation on any user, not a role. Gates leave, swap/offer and regularisation decisions.';


-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

create or replace function app.has_permission(permission_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    -- The Entity Super Admin implicitly holds every permission, so a clinic
    -- can never lock itself out by misconfiguring its own roles.
    coalesce(
      (select u.is_entity_admin
       from public.users u
       where u.auth_user_id = auth.uid() and u.is_active),
      false
    )
    or exists (
      select 1
      from public.users u
      join public.role_permissions rp on rp.role_id = u.role_id
      where u.auth_user_id = auth.uid()
        and u.is_active
        and rp.permission_code = has_permission.permission_code
    );
$$;

comment on function app.has_permission(text) is
  'Spec §4. True when the caller''s role grants the named module permission. Entity Super Admins always pass.';


-- ---------------------------------------------------------------------------
-- Branch scope
-- ---------------------------------------------------------------------------

create or replace function app.user_branch_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(ub.branch_id), '{}'::uuid[])
  from public.user_branches ub
  join public.users u on u.id = ub.user_id
  where u.auth_user_id = auth.uid()
    and u.is_active;
$$;

comment on function app.user_branch_ids() is
  'Branches the caller is assigned to (spec §2). Returned as an array so policies can use `branch_id = any(...)` and hit the index.';


create or replace function app.can_access_branch(branch_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(
      (select u.is_entity_admin
       from public.users u
       where u.auth_user_id = auth.uid() and u.is_active),
      false
    )
    or exists (
      select 1
      from public.user_branches ub
      join public.users u on u.id = ub.user_id
      where u.auth_user_id = auth.uid()
        and u.is_active
        and ub.branch_id = can_access_branch.branch_id
    );
$$;

comment on function app.can_access_branch(uuid) is
  'True when the caller is assigned to the branch, or is the Entity Super Admin who sees all of them.';


-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
-- `anon` is deliberately excluded. Nothing in ShiftDesk is public, and a
-- helper reachable before sign-in would leak tenant structure.

grant execute on function app.current_user_id()        to authenticated, service_role;
grant execute on function app.current_entity_id()      to authenticated, service_role;
grant execute on function app.current_doctor_id()      to authenticated, service_role;
grant execute on function app.is_entity_admin()        to authenticated, service_role;
grant execute on function app.is_approver()            to authenticated, service_role;
grant execute on function app.has_permission(text)     to authenticated, service_role;
grant execute on function app.user_branch_ids()        to authenticated, service_role;
grant execute on function app.can_access_branch(uuid)  to authenticated, service_role;
