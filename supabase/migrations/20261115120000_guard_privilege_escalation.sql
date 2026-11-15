-- Close two privilege-escalation paths the RLS policies alone left open.
--
-- RLS decides which ROWS a caller may write. It cannot say which COLUMNS, or
-- which VALUES. So `users_write` let anyone holding users.manage update any
-- column of any user in their entity — including setting is_entity_admin on
-- themselves — directly through the API, whatever the UI showed. And
-- `role_permissions_write` let anyone holding roles.manage attach every
-- permission in the catalogue to their own role.
--
-- These triggers enforce the rules that RLS cannot express:
--
--   * only an entity admin may make, unmake, or edit an entity admin
--   * nobody may change their own role, admin flag or active flag
--   * entity_id and auth_user_id never change after creation
--   * you cannot grant a permission you do not hold yourself
--   * you cannot edit the permissions of the role you hold
--
-- A platform admin is exempt. So is a context with no signed-in user
-- (auth.uid() is null): that is the service role, used by trusted server code
-- for provisioning, and RLS already denies anonymous callers any write.

create or replace function app.guard_user_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor_is_admin boolean := (select app.is_entity_admin());
  actor_id uuid := (select app.current_user_id());
begin
  if auth.uid() is null or (select app.is_platform_admin()) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.is_entity_admin and not actor_is_admin then
      raise exception 'Only an entity admin can create another entity admin'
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
     ) then
    raise exception 'You cannot change your own role, admin status or active status'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger users_guard_privileged_columns
  before insert or update on public.users
  for each row execute function app.guard_user_write();

create or replace function app.guard_role_permission_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target public.role_permissions := coalesce(new, old);
  actor_role uuid;
begin
  if auth.uid() is null
     or (select app.is_platform_admin())
     or (select app.is_entity_admin()) then
    return coalesce(new, old);
  end if;

  select u.role_id into actor_role
  from public.users u
  where u.auth_user_id = auth.uid() and u.is_active;

  if target.role_id = actor_role then
    raise exception 'You cannot change the permissions of your own role'
      using errcode = '42501';
  end if;

  if tg_op = 'INSERT' and not (select app.has_permission(new.permission_code)) then
    raise exception 'You cannot grant a permission you do not hold: %', new.permission_code
      using errcode = '42501';
  end if;

  return coalesce(new, old);
end;
$$;

create trigger role_permissions_guard
  before insert or update or delete on public.role_permissions
  for each row execute function app.guard_role_permission_write();

-- The forced first-login password change (Blueprint §6) has to clear the
-- user's own must_change_password flag, but users_write requires
-- users.manage, which an ordinary user does not hold. This narrow function
-- touches exactly two columns of exactly the caller's own row. The password
-- itself is changed through Supabase Auth before this is called.
create or replace function public.complete_password_change()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.users
  set must_change_password = false,
      password_changed_at = now()
  where auth_user_id = auth.uid()
    and is_active;
$$;

revoke all on function public.complete_password_change() from public, anon;
grant execute on function public.complete_password_change() to authenticated;
