-- B-05 (Demo audit, 24 Nov 2026): signing out did not end the session.
--
-- The app verifies the access token locally with getClaims() (no auth-server
-- round trip per click). Sign-out deletes the session row in auth.sessions,
-- but a copied access token still carries a valid signature until it expires,
-- so every RLS helper kept resolving its auth.uid() and returning data.
--
-- Fix it where it cannot be bypassed: every identity helper that RLS and the
-- request functions use now resolves the caller through app.session_uid(),
-- which returns auth.uid() only while the token's session_id is still a live
-- row in auth.sessions. A signed-out token resolves to nobody, so RLS returns
-- nothing, getCurrentUser() returns null and the app redirects to sign-in.
--
-- Cost: one primary-key lookup on auth.sessions. Policies already wrap these
-- helpers in a sub-select, so it runs once per statement, not once per row.
--
-- The write guards (guard_*) are deliberately untouched: they test
-- auth.uid() is null to recognise migration and service-role context, and
-- every write they protect is also gated by RLS through the helpers below.

create or replace function app.session_uid()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    -- No session claim at all (service role, migrations): nothing to check.
    when nullif(auth.jwt() ->> 'session_id', '') is null then auth.uid()
    when exists (
      select 1
      from auth.sessions s
      where s.id = (auth.jwt() ->> 'session_id')::uuid
        and s.user_id = auth.uid()
        and (s.not_after is null or s.not_after > now())
    ) then auth.uid()
    else null
  end;
$$;

comment on function app.session_uid() is
  'auth.uid(), but only while the JWT''s session is still live in auth.sessions. Signed-out tokens resolve to null.';

revoke all on function app.session_uid() from public, anon;
grant execute on function app.session_uid() to authenticated, service_role;

create or replace function app.current_user_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select u.id
  from public.users u
  where u.auth_user_id = app.session_uid()
    and u.is_active;
$$;

create or replace function app.current_entity_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select u.entity_id
  from public.users u
  where u.auth_user_id = app.session_uid()
    and u.is_active;
$$;

create or replace function app.current_doctor_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select d.id
  from public.doctors d
  join public.users u on u.id = d.user_id
  where u.auth_user_id = app.session_uid()
    and u.is_active
    and d.is_active;
$$;

create or replace function app.is_entity_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select u.is_entity_admin
     from public.users u
     where u.auth_user_id = app.session_uid()
       and u.is_active),
    false
  );
$$;

create or replace function app.is_approver()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select u.is_approver
     from public.users u
     where u.auth_user_id = app.session_uid()
       and u.is_active),
    false
  );
$$;

create or replace function app.is_platform_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.auth_user_id = app.session_uid()
      and pa.is_active
  );
$$;

create or replace function app.has_permission(permission_code text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select
    coalesce(
      (select u.is_entity_admin
       from public.users u
       where u.auth_user_id = app.session_uid() and u.is_active),
      false
    )
    or exists (
      select 1
      from public.users u
      join public.role_permissions rp on rp.role_id = u.role_id
      where u.auth_user_id = app.session_uid()
        and u.is_active
        and rp.permission_code = has_permission.permission_code
    );
$$;

create or replace function app.user_branch_ids()
returns uuid[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(ub.branch_id), '{}'::uuid[])
  from public.user_branches ub
  join public.users u on u.id = ub.user_id
  where u.auth_user_id = app.session_uid()
    and u.is_active;
$$;

create or replace function app.can_access_branch(branch_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select
    coalesce(
      (select u.is_entity_admin
       from public.users u
       where u.auth_user_id = app.session_uid() and u.is_active),
      false
    )
    or exists (
      select 1
      from public.user_branches ub
      join public.users u on u.id = ub.user_id
      where u.auth_user_id = app.session_uid()
        and u.is_active
        and ub.branch_id = can_access_branch.branch_id
    );
$$;

create or replace function app.current_doctor_branch_ids()
returns uuid[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(db.branch_id), '{}'::uuid[])
  from public.doctor_branches db
  join public.doctors d on d.id = db.doctor_id
  join public.users u on u.id = d.user_id
  where u.auth_user_id = app.session_uid()
    and u.is_active
    and d.is_active;
$$;

create or replace function app.doctor_in_user_branches(doctor_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.doctor_branches db
    join public.user_branches ub on ub.branch_id = db.branch_id
    join public.users u on u.id = ub.user_id
    where u.auth_user_id = app.session_uid()
      and u.is_active
      and db.doctor_id = doctor_in_user_branches.doctor_id
  );
$$;

create or replace function app.is_reporting_manager_for(doctor_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.doctors d
    join public.users u on u.id = d.reporting_manager_user_id
    where d.id = is_reporting_manager_for.doctor_id
      and u.auth_user_id = app.session_uid()
      and u.is_active
  );
$$;
