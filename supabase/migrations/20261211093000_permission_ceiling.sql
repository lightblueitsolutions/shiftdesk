-- BUG-04 (audit 11 Dec 2026): anyone with users.manage could escalate
-- privileges inside the tenant.
--
-- app.guard_user_write only stopped changes to your OWN role/admin/active
-- flags and to entity admins. A branch manager could still:
--   * create a user with an all-powerful role, set its password, sign in as it;
--   * tick is_approver on themselves (the column was unguarded);
--   * insert user_branches rows giving themselves every branch;
--   * reset the password of a more senior non-admin and sign in as them.
--
-- The rule added here is "you can only hand out what you hold": a non-admin
-- may give, edit, deactivate or delete a user only if every permission of
-- that user's role is one the caller holds too. role_permissions already
-- has that rule (app.guard_role_permission_write), so editing a role to
-- add permissions was closed before this migration.
--
-- auth.uid() null (service role, provisioning, admin scripts) and platform
-- admins keep bypassing, exactly as before.

-- ---------------------------------------------------------------------------
-- The ceiling test
-- ---------------------------------------------------------------------------

-- True when the caller holds every permission of p_role_id (or is an entity
-- admin). A null role carries no permissions, so it is always within.
create or replace function app.role_within_caller(p_role_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_role_id is null
      or (select app.is_entity_admin())
      or not exists (
           select 1
           from public.role_permissions rp
           where rp.role_id = p_role_id
             and not (select app.has_permission(rp.permission_code))
         );
$$;

comment on function app.role_within_caller(uuid) is
  'BUG-04: true when the caller holds every permission of the role, or is an entity admin. "You can only grant what you hold."';

revoke all on function app.role_within_caller(uuid) from public, anon;
grant execute on function app.role_within_caller(uuid) to authenticated, service_role;

-- Same test for the app's server actions and forms, which reach only the
-- public schema. Answers only for roles in the caller's own organisation.
create or replace function public.can_grant_role(p_role_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1 from public.roles r
           where r.id = p_role_id and r.entity_id = (select app.current_entity_id())
         )
     and (select app.role_within_caller(p_role_id));
$$;

revoke all on function public.can_grant_role(uuid) from public, anon;
grant execute on function public.can_grant_role(uuid) to authenticated, service_role;

-- True when the caller may manage this user at all: same organisation, and
-- the user's current role (and admin flag) are within the caller's own.
create or replace function app.user_within_caller(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users u
    where u.id = p_user_id
      and u.entity_id = (select app.current_entity_id())
      and (not u.is_entity_admin or (select app.is_entity_admin()))
      and (select app.role_within_caller(u.role_id))
  );
$$;

revoke all on function app.user_within_caller(uuid) from public, anon;
grant execute on function app.user_within_caller(uuid) to authenticated, service_role;

create or replace function public.can_manage_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select app.user_within_caller(p_user_id));
$$;

revoke all on function public.can_manage_user(uuid) from public, anon;
grant execute on function public.can_manage_user(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- users: insert / update guard
-- ---------------------------------------------------------------------------
-- Copied from 20261115120000_guard_privilege_escalation.sql (the only
-- definition; production matches it apart from one comment, checked 11 Dec
-- 2026); the BUG-04 checks are
-- marked.

create or replace function app.guard_user_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor_is_admin boolean := (select app.is_entity_admin());
  actor_id uuid := (select app.current_user_id());
  actor_is_approver boolean := coalesce(
    (select u.is_approver from public.users u where u.id = (select app.current_user_id())), false);
begin
  if auth.uid() is null or (select app.is_platform_admin()) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_entity_admin and not actor_is_admin then
      raise exception 'Only an entity admin can create another entity admin'
        using errcode = '42501';
    end if;
    -- BUG-04: no handing out a role with permissions the caller lacks.
    if not (select app.role_within_caller(new.role_id)) then
      raise exception 'You cannot give a role with permissions you do not hold yourself'
        using errcode = '42501';
    end if;
    -- BUG-04: only an admin or an approver can make someone an approver.
    if new.is_approver and not (actor_is_admin or actor_is_approver) then
      raise exception 'Only an entity admin or an approver can make someone an approver'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- UPDATE
  if new.entity_id is distinct from old.entity_id then
    raise exception 'A user cannot be moved to another organisation'
      using errcode = '42501';
  end if;

  if new.auth_user_id is distinct from old.auth_user_id then
    raise exception 'A user''s sign-in account cannot be reassigned'
      using errcode = '42501';
  end if;

  if (old.is_entity_admin or new.is_entity_admin) and not actor_is_admin then
    raise exception 'Only an entity admin can edit an entity admin'
      using errcode = '42501';
  end if;

  if old.id = actor_id and (
       new.role_id is distinct from old.role_id
       or new.is_entity_admin is distinct from old.is_entity_admin
       or new.is_active is distinct from old.is_active
       or new.is_approver is distinct from old.is_approver   -- BUG-04
     ) then
    raise exception 'You cannot change your own role, admin status, approver status or active status'
      using errcode = '42501';
  end if;

  -- BUG-04: a user more powerful than the caller cannot be edited at all —
  -- not their profile, password flag, active status or anything else.
  if old.id is distinct from actor_id and not (select app.role_within_caller(old.role_id)) then
    raise exception 'You cannot edit a user whose role has permissions you do not hold'
      using errcode = '42501';
  end if;

  -- BUG-04: nor promoted beyond the caller.
  if new.role_id is distinct from old.role_id and not (select app.role_within_caller(new.role_id)) then
    raise exception 'You cannot give a role with permissions you do not hold yourself'
      using errcode = '42501';
  end if;

  if new.is_approver is distinct from old.is_approver and not (actor_is_admin or actor_is_approver) then
    raise exception 'Only an entity admin or an approver can change who is an approver'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- users: delete guard (the insert/update trigger never saw deletes)
-- ---------------------------------------------------------------------------

create or replace function app.guard_user_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null or (select app.is_platform_admin()) then
    return old;
  end if;
  if old.id = (select app.current_user_id()) then
    raise exception 'You cannot delete your own login' using errcode = '42501';
  end if;
  if old.is_entity_admin and not (select app.is_entity_admin()) then
    raise exception 'Only an entity admin can delete an entity admin' using errcode = '42501';
  end if;
  if not (select app.role_within_caller(old.role_id)) then
    raise exception 'You cannot delete a user whose role has permissions you do not hold' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger users_guard_delete
  before delete on public.users
  for each row execute function app.guard_user_delete();

-- ---------------------------------------------------------------------------
-- user_branches: only branches you have, never for yourself
-- ---------------------------------------------------------------------------
-- A non-admin may link a user only to a branch they are assigned to
-- themselves, never change their own branch links, and only touch users
-- within their ceiling. Entity admins keep full control.

alter policy user_branches_write on public.user_branches
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (select app.has_permission('users.manage'))
      and (
        (select app.is_entity_admin())
        or (
          user_id <> (select app.current_user_id())
          and (select app.can_access_branch(branch_id))
          and (select app.user_within_caller(user_id))
        )
      )
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (select app.has_permission('users.manage'))
      and (
        (select app.is_entity_admin())
        or (
          user_id <> (select app.current_user_id())
          and (select app.can_access_branch(branch_id))
          and (select app.user_within_caller(user_id))
        )
      )
    )
  );
