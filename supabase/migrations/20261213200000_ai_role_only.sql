-- AI assistant (MCP) access is set per role only (Ibrahim, 13 Dec 2026): no organisation-wide
-- switch any more. Decision log #17.
--
--   * Role Master: one item per role, "AI assistant (MCP)". No for every role, new and copied
--     included. The Entity Super Admin (users.is_entity_admin) always has it. When the plan does
--     not include AI the tick is locked and turning it on is refused (ai_not_in_plan), so the
--     plan add-on lock moves here from the organisation switch (§22.4).
--   * Each user whose role has the tick gets their own "AI Assistant" switch, now Off by
--     default. Only after they switch it On is the /connect-ai link shown to them.
--   * The two Role Master permissions ai_assistant.view / ai_assistant.manage showed as a second
--     AI entry in the permission list. They go; the Settings, AI Assistant screen (connections,
--     Disconnect, everyone's AI Activity) is the Super Admin's.
--   * Turning a role's tick off, or a user's own switch off, still ends that user's live AI
--     connections at once (app.ai_roles_changed, app.ai_users_changed).
--
-- Safe to run once on production, which has every migration up to 20261213182606, and on a
-- fresh database. Nothing here switches AI on for anyone.

-- ---------------------------------------------------------------- 1. existing data
-- Read while the organisation switch still exists (skipped when it is already gone).
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'entities' and column_name = 'ai_assistant_on') then
    -- A role ticked in an organisation whose switch is Off gave nobody access. Without the
    -- switch that tick would start granting it, so it goes back to No. Roles in an organisation
    -- that had switched AI on keep their tick: their administrator chose it.
    execute 'update public.roles r set ai_assistant = false
               from public.entities e
              where e.id = r.entity_id and r.ai_assistant and not e.ai_assistant_on';
  end if;
end $$;

-- The user's own switch is Off by default. Everyone goes Off except a user who has a live AI
-- connection right now (possible only where an organisation had switched AI on): their switch
-- stays On so a working connection is not cut by this change.
alter table public.users alter column ai_access_on set default false;
update public.users u set ai_access_on = false
 where u.ai_access_on
   and not exists (select 1 from app.ai_connections c where c.user_id = u.id and c.ended_at is null);

-- ---------------------------------------------------------------- 2. why a user may not use AI
-- The list without 'tenant_off': inactive, plan, role_off, user_off.
create or replace function app.ai_refusal(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when u.id is null or not u.is_active or e.id is null or not e.is_active then 'inactive'
    when not app.plan_allows_ai(e.id) then 'plan'
    when not (u.is_entity_admin or coalesce(r.ai_assistant, false)) then 'role_off'
    when not u.ai_access_on then 'user_off'
  end
  from (select p_user as id) x
  left join public.users u on u.id = x.id
  left join public.entities e on e.id = u.entity_id
  left join public.roles r on r.id = u.role_id
$$;
revoke all on function app.ai_refusal(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 3. the switches change only through their functions
-- As in 20261213100000, without the organisation branch, and a new user's own switch starts Off.
create or replace function app.guard_ai_switches()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_through_function boolean := coalesce(current_setting('app.ai_write', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    -- No for every new or copied role (§22.5); Off for every new user (§22.6).
    if tg_table_name = 'roles' then new.ai_assistant := false; end if;
    if tg_table_name = 'users' then new.ai_access_on := false; end if;
    return new;
  end if;
  if auth.uid() is null or v_through_function then return new; end if;
  -- (Nested ifs: PL/pgSQL does not short-circuit a missing record field.)
  if tg_table_name = 'roles' then
    if new.ai_assistant is distinct from old.ai_assistant then
      raise exception 'A role''s AI assistant (MCP) setting is changed on its own card in Role Master.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_table_name = 'users' then
    if new.ai_access_on is distinct from old.ai_access_on then
      raise exception 'AI assistant can only be switched by the person themselves, on their AI Assistant page.' using errcode = '42501';
    end if;
    -- An AI app must never change how its own user signs in (D: not_through_ai).
    if (select app.via_ai_token()) and (
         new.two_factor_on is distinct from old.two_factor_on
      or new.two_factor_locked is distinct from old.two_factor_locked
      or new.two_factor_totp_secret is distinct from old.two_factor_totp_secret
      or new.two_factor_totp_confirmed_at is distinct from old.two_factor_totp_confirmed_at
      or new.must_change_password is distinct from old.must_change_password
      or new.password_changed_at is distinct from old.password_changed_at
      or new.is_entity_admin is distinct from old.is_entity_admin) then
      raise exception 'Sign-in settings can only be changed in ShiftDesk itself, not through an AI assistant.'
        using errcode = '42501', hint = 'not_through_ai';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_ai_switches on public.entities;

-- ---------------------------------------------------------------- 4. ending connections
-- As in 20261213100000, without the 'tenant_off' case.
create or replace function app.ai_users_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_refusal text;
begin
  if not exists (select 1 from app.ai_connections c where c.user_id = new.id and c.ended_at is null) then return new; end if;
  v_refusal := app.ai_refusal(new.id);
  if v_refusal is not null then
    perform app.ai_end_where(new.entity_id, new.id, null,
      case v_refusal when 'role_off' then 'role_off' when 'user_off' then 'own_switch' else 'user_off' end,
      app.current_user_id());
  end if;
  return new;
end;
$$;

drop trigger if exists entities_ai_changed on public.entities;
drop function if exists app.ai_entities_changed();
drop function if exists public.set_ai_assistant_access(boolean);

-- ---------------------------------------------------------------- 5. Role Master
-- Same rules as before (roles.manage, not a built-in template role, not your own role, no role
-- with permissions you do not hold unless you are the Super Admin). The organisation check is
-- gone; turning it on needs a plan that includes AI (§22.4 add-on lock).
create or replace function public.set_role_ai_assistant(p_role_id uuid, p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_entity uuid := (select app.current_entity_id());
  v_admin boolean := (select app.is_entity_admin());
  r public.roles;
begin
  if v_entity is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if app.via_ai_token() then perform app.ai_fail('not_through_ai', 'AI assistant settings can only be changed in ShiftDesk itself, not through an AI assistant.'); end if;
  if not app.has_permission('roles.manage') then perform app.ai_fail('forbidden', 'You do not have permission to manage roles.'); end if;
  select * into r from public.roles where id = p_role_id and entity_id = v_entity;
  if r.id is null then perform app.ai_fail('not_found', 'That role no longer exists.'); end if;
  if r.is_system then perform app.ai_fail('system_role', 'Built-in template roles cannot be changed. Copy it to make your own version.'); end if;
  if not v_admin then
    if exists (select 1 from public.users u where u.id = (select app.current_user_id()) and u.role_id = p_role_id) then
      perform app.ai_fail('own_role', 'You cannot change the role you hold yourself.');
    end if;
    if not (select app.role_within_caller(p_role_id)) then
      perform app.ai_fail('outranked', 'This role has permissions you don''t hold, so you can''t change it.');
    end if;
  end if;
  if coalesce(p_on, false) and not r.ai_assistant and not app.plan_allows_ai(v_entity) then
    perform app.ai_fail('ai_not_in_plan', 'Your plan does not include AI assistant (MCP). Ask about an upgrade from Settings, Subscription.');
  end if;
  if r.ai_assistant is distinct from coalesce(p_on, false) then
    perform set_config('app.ai_write', 'on', true);
    update public.roles set ai_assistant = coalesce(p_on, false) where id = p_role_id;
    perform set_config('app.ai_write', '', true);
  end if;
  return jsonb_build_object('ok', true, 'on', coalesce(p_on, false));
end;
$$;

-- ---------------------------------------------------------------- 6. the signed-in user's own state
create or replace function public.my_ai_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := (select app.current_user_id()); r record;
begin
  if v_user is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  select u.full_name, u.username, u.ai_access_on, u.is_entity_admin,
         coalesce(ro.name, case when u.is_entity_admin then 'Super Admin' end) as role_name,
         (u.is_entity_admin or coalesce(ro.ai_assistant, false)) as role_ok,
         coalesce(e.trade_name, e.legal_name) as entity_name, app.plan_allows_ai(e.id) as plan_ok
    into r
    from public.users u join public.entities e on e.id = u.entity_id left join public.roles ro on ro.id = u.role_id
    where u.id = v_user;
  return jsonb_build_object(
    'user_name', r.full_name, 'username', r.username, 'role_name', r.role_name, 'organisation', r.entity_name,
    'plan_ok', r.plan_ok, 'role_ok', r.role_ok, 'user_on', r.ai_access_on,
    'refusal', app.ai_refusal(v_user),
    'connections', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'ai_app', c.client_name, 'connected_at', c.connected_at, 'last_used_at', c.last_used_at,
        'actions_7d', (select count(*) from app.ai_activity a where a.connection_id = c.id and a.kind = 'tool_called'
                         and a.occurred_at > now() - interval '7 days'))
      order by c.connected_at) from app.ai_connections c where c.user_id = v_user and c.ended_at is null), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------- 7. the Super Admin's screen (Settings, AI Assistant)
-- Was ai_assistant.view / ai_assistant.manage; those permissions go below, so the Entity Super
-- Admin is the one who sees every connection and everyone's AI Activity, and disconnects
-- anyone's AI app.
create or replace function public.ai_assistant_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_entity uuid := (select app.current_entity_id());
begin
  if v_entity is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if not app.is_entity_admin() then perform app.ai_fail('forbidden', 'Only the Super Admin can see AI assistant settings.'); end if;
  return jsonb_build_object('plan_ok', app.plan_allows_ai(v_entity));
end;
$$;

create or replace function public.ai_connections_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_entity uuid := (select app.current_entity_id());
begin
  if v_entity is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if not app.is_entity_admin() then perform app.ai_fail('forbidden', 'Only the Super Admin can see everyone''s AI connections.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'user_id', c.user_id, 'user_name', u.full_name,
      'role_name', coalesce(r.name, case when u.is_entity_admin then 'Super Admin' end), 'ai_app', c.client_name,
      'connected_at', c.connected_at, 'last_used_at', c.last_used_at) order by u.full_name, c.connected_at)
    from app.ai_connections c join public.users u on u.id = c.user_id left join public.roles r on r.id = u.role_id
    where c.entity_id = v_entity and c.ended_at is null), '[]'::jsonb);
end;
$$;

-- Disconnect one connection (own, or anyone's for the Super Admin), all of the caller's own
-- (p_scope 'mine'), or every one in the organisation (p_scope 'all', Super Admin).
create or replace function public.ai_disconnect(p_id uuid default null, p_scope text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_entity uuid := (select app.current_entity_id());
  v_user uuid := (select app.current_user_id());
  v_owner uuid;
  n integer := 0;
begin
  if v_user is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if app.via_ai_token() then perform app.ai_fail('not_through_ai', 'AI connections can only be ended in ShiftDesk itself, not through an AI assistant.'); end if;
  if p_id is not null then
    select c.user_id into v_owner from app.ai_connections c where c.id = p_id and c.entity_id = v_entity and c.ended_at is null;
    if v_owner is null then perform app.ai_fail('not_found', 'That connection has already ended.'); end if;
    if v_owner <> v_user and not app.is_entity_admin() then
      perform app.ai_fail('forbidden', 'Only the Super Admin can disconnect someone else''s AI assistant.');
    end if;
    n := app.ai_end(array[p_id], case when v_owner = v_user then 'own' else 'admin' end, v_user);
  elsif p_scope = 'mine' then
    n := app.ai_end_where(v_entity, v_user, null, 'own_all', v_user);
  elsif p_scope = 'all' then
    if not app.is_entity_admin() then
      perform app.ai_fail('forbidden', 'Only the Super Admin can disconnect everyone''s AI assistant.');
    end if;
    n := app.ai_end_where(v_entity, null, null, 'admin_all', v_user);
  else
    perform app.ai_fail('invalid_request', 'Choose what to disconnect.');
  end if;
  return jsonb_build_object('ok', true, 'ended', n);
end;
$$;

-- One user's own (p_all false), or everyone's for the Super Admin (p_all true).
create or replace function public.ai_activity(p_all boolean default false, p_user uuid default null, p_role uuid default null,
  p_ai_app text default null, p_from timestamptz default null, p_to timestamptz default null, p_kind text default null,
  p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_entity uuid := (select app.current_entity_id());
  v_user uuid := (select app.current_user_id());
begin
  if v_user is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if app.via_ai_token() then perform app.ai_fail('not_through_ai', 'AI Activity is read in ShiftDesk itself, not through an AI assistant.'); end if;
  if coalesce(p_all, false) and not app.is_entity_admin() then
    perform app.ai_fail('forbidden', 'Only the Super Admin can see everyone''s AI Activity.');
  end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'at') desc, (x ->> 'id')::bigint desc) from (
    select jsonb_build_object('id', a.id, 'at', a.occurred_at, 'user_id', a.user_id, 'user_name', u.full_name,
      'role_name', coalesce(r.name, case when u.is_entity_admin then 'Super Admin' end), 'by_name', b.full_name,
      'ai_app', a.ai_app, 'kind', a.kind, 'tool', a.tool, 'action', a.action, 'changed', a.changed, 'result', a.result,
      'reason', a.reason, 'record_type', a.record_type, 'record_id', a.record_id, 'link', a.link) x
    from app.ai_activity a
    left join public.users u on u.id = a.user_id
    left join public.roles r on r.id = u.role_id
    left join public.users b on b.id = a.by_user_id
    where a.entity_id = v_entity
      and (case when coalesce(p_all, false) then (p_user is null or a.user_id = p_user) else a.user_id = v_user end)
      and (p_role is null or u.role_id = p_role)
      and (p_ai_app is null or a.ai_app = p_ai_app)
      and (p_from is null or a.occurred_at >= p_from) and (p_to is null or a.occurred_at < p_to)
      and (p_kind is null or (p_kind = 'changed') = a.changed)
    order by a.occurred_at desc, a.id desc
    limit least(greatest(coalesce(p_limit, 100), 1), 1000) offset greatest(coalesce(p_offset, 0), 0)) t), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------- 8. one AI item in Role Master
-- The two permission-list entries (module "AI Assistant") duplicated the role's own AI card.
delete from public.role_permissions where permission_code in ('ai_assistant.view', 'ai_assistant.manage');
delete from public.permissions where code in ('ai_assistant.view', 'ai_assistant.manage');

-- ---------------------------------------------------------------- 9. the organisation switch goes
alter table public.entities drop column if exists ai_assistant_on;

comment on column public.plans.ai_assistant is
  '§22.4: whether this plan includes AI assistant (MCP). Where false the Role Master tick shows locked with an upgrade note and cannot be turned on (ai_not_in_plan).';
comment on column public.roles.ai_assistant is
  '§22.5: AI assistant (MCP) for users of this role, the one AI setting in Role Master. No for every role, new and copied included. Changed only through set_role_ai_assistant.';
comment on column public.users.ai_access_on is
  '§22.6: the user''s own AI Assistant switch, Off by default. The connect link shows only while it is On. Changed only by the user, through set_my_ai_access.';
