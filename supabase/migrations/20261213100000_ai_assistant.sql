-- LBIT v6.1 §22 AI connector (MCP): the switches, the gate, ending connections, AI Activity.
-- Decision log #12 to #16. Ported from QuDesk's 20261212002100_ai_assistant.sql, adapted to
-- ShiftDesk's schema (app.* helpers, users.auth_user_id, the is_entity_admin flag in place of
-- a Super Admin role, one-row-per-field audit_logs).
--
-- A user connects an AI app (Claude, ChatGPT, ...) through Supabase's OAuth 2.1 server. Each
-- token the app gets carries the user's auth id, a session id and the app's `client_id`.
-- ShiftDesk accepts such a token only while ALL of these hold, checked on every statement in
-- app.session_uid() (which every RLS helper already resolves the caller through), so ending
-- any of them stops the token at once, before its hour runs out:
--   * the connection exists and is live: ShiftDesk's own connect page made it, after the
--     normal sign-in and a fresh two-factor step where the role needs one (§22.2), and nobody
--     disconnected it;
--   * the organisation's AI assistant access is On (§22.4, Off by default) and its plan has it;
--   * the user's role may connect an AI assistant (§22.5, No by default; the Entity Super
--     Admin, which ShiftDesk keeps as a flag rather than a role, always may);
--   * the user's own "My AI access" is On (§22.6);
--   * the user is active, and Supabase still holds the session.
-- What the AI may do is then exactly what the user may do: the same RLS, permissions, branch
-- scope and audit. Every audit row written under an AI token carries the AI app's name in
-- audit_logs.via_ai, shown as "via AI assistant (<name>)" (§22.7).
--
-- Written here, applied by CI after merge (decision #4). Nothing is switched on by it: every
-- organisation starts with AI assistant access Off.

-- ---------------------------------------------------------------- 1. switches
alter table public.plans add column if not exists ai_assistant boolean not null default true;
alter table public.entities add column if not exists ai_assistant_on boolean not null default false;
alter table public.roles add column if not exists ai_assistant boolean not null default false;
alter table public.users add column if not exists ai_access_on boolean not null default true;
alter table public.audit_logs add column if not exists via_ai text check (via_ai is null or char_length(via_ai) between 1 and 80);

comment on column public.plans.ai_assistant is
  '§22.4: whether this plan includes AI assistant access. Where false the organisation switch shows locked with an upgrade note.';
comment on column public.entities.ai_assistant_on is
  '§22.4: AI assistant access for the whole organisation. Off for every new organisation. Changed only through set_ai_assistant_access.';
comment on column public.roles.ai_assistant is
  '§22.5: whether users of this role may connect an AI assistant. No for every role, new and copied included. Changed only through set_role_ai_assistant.';
comment on column public.users.ai_access_on is
  '§22.6: the user''s own My AI access switch. Changed only by the user, through set_my_ai_access.';
comment on column public.audit_logs.via_ai is
  '§22.7: the AI app''s registered name when the change was made through an AI connection; null for a change made on screen.';

-- ---------------------------------------------------------------- 2. tables (schema app: not reachable through the API)
create table if not exists app.ai_connections (
  id            uuid primary key default gen_random_uuid(),
  entity_id     uuid not null references public.entities (id) on delete cascade,
  user_id       uuid not null,
  client_id     uuid not null,
  client_name   text not null check (char_length(client_name) between 1 and 80),
  connected_at  timestamptz not null default now(),
  last_used_at  timestamptz,
  ended_at      timestamptz,
  ended_reason  text check (ended_reason in ('own', 'own_all', 'own_switch', 'admin', 'admin_all', 'tenant_off', 'role_off', 'user_off', 'two_factor_reset')),
  ended_by      uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint ai_connections_user_fkey foreign key (entity_id, user_id) references public.users (entity_id, id) on delete cascade
);
comment on table app.ai_connections is
  '§22: one row per AI app a user connected through ShiftDesk''s own connect page. An AI token is accepted only while its row is live.';
create unique index if not exists ai_connections_live_uq on app.ai_connections (user_id, client_id) where ended_at is null;
create index if not exists ai_connections_entity_idx on app.ai_connections (entity_id, connected_at desc);
alter table app.ai_connections enable row level security;
revoke all on app.ai_connections from public, anon, authenticated;
create trigger set_updated_at before update on app.ai_connections
  for each row execute function extensions.moddatetime (updated_at);

-- AI Activity (§22.7): every connection, disconnection, refusal and tool call. Append-only.
create table if not exists app.ai_activity (
  id             bigint generated always as identity primary key,
  entity_id      uuid not null references public.entities (id) on delete cascade,
  user_id        uuid,             -- whose AI connection (public.users id)
  by_user_id     uuid,             -- who did it, when someone else did (an administrator's Disconnect)
  connection_id  uuid,
  ai_app         text not null check (char_length(ai_app) between 1 and 80),
  kind           text not null check (kind in ('connected', 'disconnected', 'refused', 'tool_called')),
  tool           text check (tool is null or tool ~ '^[a-z_]{2,40}$'),
  action         text check (action is null or char_length(action) between 1 and 200),
  changed        boolean not null default false,
  result         text not null check (result in ('done', 'refused')),
  reason         text check (reason is null or char_length(reason) <= 40),
  record_type    text check (record_type is null or char_length(record_type) <= 40),
  record_id      text check (record_id is null or char_length(record_id) <= 80),
  link           text check (link is null or link ~ '^/app[A-Za-z0-9/_?=&.-]{0,200}$'),
  occurred_at    timestamptz not null default now()
);
comment on table app.ai_activity is
  '§22.7 AI Activity: append-only record of everything done through an AI connection. Read through public.ai_activity().';
create index if not exists ai_activity_entity_idx on app.ai_activity (entity_id, occurred_at desc);
create index if not exists ai_activity_user_idx on app.ai_activity (user_id, occurred_at desc);
create index if not exists ai_activity_connection_idx on app.ai_activity (connection_id, occurred_at desc);
alter table app.ai_activity enable row level security;
revoke all on app.ai_activity from public, anon, authenticated;

create or replace function app.guard_ai_activity_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- An organisation being deleted takes its AI Activity with it (the parent row is gone by then).
  if tg_op = 'DELETE' and not exists (select 1 from public.entities e where e.id = old.entity_id) then
    return old;
  end if;
  raise exception 'AI Activity is append-only: entries cannot be changed or deleted.' using errcode = '42501';
end;
$$;
create trigger guard_append_only before update or delete on app.ai_activity
  for each row execute function app.guard_ai_activity_append_only();

-- Simple fixed-window counters for the AI rate limits (§22.3, §13).
create table if not exists app.ai_rate_counters (
  key     text not null,
  bucket  timestamptz not null,
  hits    integer not null default 0,
  primary key (key, bucket)
);
alter table app.ai_rate_counters enable row level security;
revoke all on app.ai_rate_counters from public, anon, authenticated;

create or replace function app.ai_rate_hit(p_key text, p_max integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_bucket timestamptz := to_timestamp(floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  delete from app.ai_rate_counters where key = p_key and bucket < v_bucket;
  insert into app.ai_rate_counters as c (key, bucket, hits) values (p_key, v_bucket, 1)
    on conflict (key, bucket) do update set hits = c.hits + 1
    returning c.hits into v_hits;
  return v_hits <= p_max;
end;
$$;

-- ---------------------------------------------------------------- 3. small helpers
create or replace function app.ai_fail(p_code text, p_message text)
returns void language plpgsql set search_path = '' as $$
begin
  raise exception '%', p_message using errcode = '42501', hint = p_code;
end;
$$;

-- The client_id of the AI app whose token is calling, or null for a normal sign-in.
create or replace function app.ai_client_id()
returns uuid language plpgsql stable set search_path = '' as $$
declare v text := nullif(auth.jwt() ->> 'client_id', '');
begin
  if v is null or v !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return null; end if;
  return v::uuid;
end;
$$;

-- True when the caller's token was issued to an AI app (whatever the client_id looks like).
create or replace function app.via_ai_token()
returns boolean language sql stable set search_path = '' as $$
  select nullif(auth.jwt() ->> 'client_id', '') is not null
$$;

-- The registered name of an AI app, as the app itself gave it (ShiftDesk cannot verify it).
create or replace function app.ai_client_name(p_client uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  select coalesce(nullif(left(btrim(c.client_name), 80), ''), 'AI assistant') into v
  from auth.oauth_clients c where c.id = p_client and c.deleted_at is null;
  return v;
end;
$$;

create or replace function app.plan_allows_ai(p_entity uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.ai_assistant from public.entities e join public.plans p on p.tier = e.subscription_tier
                   where e.id = p_entity), true)
$$;

-- Why a user (public.users id) may not use an AI assistant now, or null when they may.
create or replace function app.ai_refusal(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when u.id is null or not u.is_active or e.id is null or not e.is_active then 'inactive'
    when not app.plan_allows_ai(e.id) then 'plan'
    when not e.ai_assistant_on then 'tenant_off'
    when not (u.is_entity_admin or coalesce(r.ai_assistant, false)) then 'role_off'
    when not u.ai_access_on then 'user_off'
  end
  from (select p_user as id) x
  left join public.users u on u.id = x.id
  left join public.entities e on e.id = u.entity_id
  left join public.roles r on r.id = u.role_id
$$;

-- ---------------------------------------------------------------- 4. the gate
-- True when an AI token may act now. Reads auth.uid() directly (never app.session_uid(), which
-- calls this) so it cannot recurse.
create or replace function app.ai_token_ok()
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_client uuid := app.ai_client_id();
  v_user uuid;
begin
  if auth.uid() is null or v_client is null then return false; end if;
  select u.id into v_user from public.users u where u.auth_user_id = auth.uid() and u.is_active;
  if v_user is null then return false; end if;
  return exists (select 1 from app.ai_connections c join public.users u on u.id = c.user_id
                 where c.user_id = v_user and c.client_id = v_client and c.ended_at is null and c.entity_id = u.entity_id)
     and app.ai_refusal(v_user) is null;
end;
$$;

-- B-05's session check (20261126090000), plus the AI gate: a token issued to an AI app
-- resolves to nobody unless its connection and every switch allow it. Every RLS helper
-- (current_user_id, current_entity_id, has_permission, ...) resolves the caller through here,
-- so a refused token reads and writes nothing.
create or replace function app.session_uid()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select app.via_ai_token()) and not (select app.ai_token_ok()) then null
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

revoke all on function app.ai_token_ok(), app.ai_refusal(uuid), app.plan_allows_ai(uuid), app.ai_client_name(uuid),
  app.ai_rate_hit(text, integer, integer), app.ai_fail(text, text) from public, anon, authenticated;
grant execute on function app.ai_token_ok(), app.ai_client_id(), app.via_ai_token() to authenticated, service_role;

-- ---------------------------------------------------------------- 5. the switches change only through their functions
-- set_config('app.ai_write', 'on', true) is set by the functions below for the one update
-- they make. auth.uid() null (migrations, the service role) passes, like the house guards.
create or replace function app.guard_ai_switches()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_through_function boolean := coalesce(current_setting('app.ai_write', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    -- Off for every new organisation; No for every new or copied role (§22.4, §22.5).
    if tg_table_name = 'entities' then new.ai_assistant_on := false; end if;
    if tg_table_name = 'roles' then new.ai_assistant := false; end if;
    if tg_table_name = 'users' then new.ai_access_on := true; end if;
    return new;
  end if;
  if auth.uid() is null or v_through_function then return new; end if;
  -- (Nested ifs: PL/pgSQL does not short-circuit a missing record field.)
  if tg_table_name = 'entities' then
    if new.ai_assistant_on is distinct from old.ai_assistant_on then
      raise exception 'AI assistant access is changed on Settings, AI Assistant.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_table_name = 'roles' then
    if new.ai_assistant is distinct from old.ai_assistant then
      raise exception 'A role''s AI assistant setting is changed on its own card in Role Master.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_table_name = 'users' then
    if new.ai_access_on is distinct from old.ai_access_on then
      raise exception 'My AI access can only be switched by the person themselves, on their AI Assistant page.' using errcode = '42501';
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
create trigger guard_ai_switches before insert or update on public.entities
  for each row execute function app.guard_ai_switches();
create trigger guard_ai_switches before insert or update on public.roles
  for each row execute function app.guard_ai_switches();
create trigger guard_ai_switches before insert or update on public.users
  for each row execute function app.guard_ai_switches();

-- ---------------------------------------------------------------- 6. audit rows say "via AI assistant"
-- The trail trigger as of 20261115200000, plus: via_ai, the AI connection's name as context,
-- an actor named by a server function where there is no signed-in user (the connect page),
-- and last_used_at left out (it changes on every AI tool call).
create or replace function app.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_entity uuid := case when tg_table_name = 'entities' then (v_row->>'id')::uuid else (v_row->>'entity_id')::uuid end;
  v_actor uuid := coalesce(app.current_user_id(), nullif(current_setting('app.audit_actor', true), '')::uuid);
  v_record uuid := case when v_row ? 'id' then (v_row->>'id')::uuid end;
  v_via text := case when app.ai_client_id() is not null then coalesce(app.ai_client_name(app.ai_client_id()), 'AI assistant') end;
  v_context text := coalesce(
    v_row->>'full_name', v_row->>'short_name', v_row->>'name', v_row->>'legal_name', v_row->>'label',
    v_row->>'username', v_row->>'permission_code', v_row->>'client_name'
  );
  v_doctor text;
  k text;
begin
  if v_entity is null or not exists (select 1 from public.entities e where e.id = v_entity) then
    return null;
  end if;
  if v_actor is not null and not exists (select 1 from public.users u where u.id = v_actor and u.entity_id = v_entity) then
    v_actor := null;
  end if;

  if tg_table_name <> 'doctors' and v_row ? 'doctor_id' then
    select d.full_name into v_doctor from public.doctors d where d.id = (v_row->>'doctor_id')::uuid;
  end if;
  v_context := concat_ws(' · ', coalesce(v_context, v_doctor),
    coalesce(v_row->>'shift_date', v_row->>'work_date', v_row->>'period_month'));
  v_context := nullif(v_context, '');

  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(v_new) loop
      continue when k in ('updated_at', 'created_at', 'starts_at', 'ends_at', 'last_used_at');
      if v_new->k is distinct from v_old->k then
        insert into public.audit_logs (entity_id, actor_user_id, table_name, record_id, action, field_name, old_value, new_value, context, via_ai)
        values (v_entity, v_actor, tg_table_name, v_record, 'update', k, v_old->>k, v_new->>k, v_context, v_via);
      end if;
    end loop;
  else
    insert into public.audit_logs (entity_id, actor_user_id, table_name, record_id, action, context, via_ai)
    values (v_entity, v_actor, tg_table_name, v_record, lower(tg_op)::public.audit_action, v_context, v_via);
  end if;
  return null;
end;
$$;
revoke all on function app.audit_row() from public, anon, authenticated;

-- Connections and disconnections show in the Audit Trail too (§22.7).
create trigger audit_row after insert or update or delete on app.ai_connections
  for each row execute function app.audit_row();

-- ---------------------------------------------------------------- 7. ending connections
-- Marks connections ended, withdraws the app's consent, deletes its Supabase sessions (so it
-- cannot refresh) and writes one AI Activity row each.
create or replace function app.ai_end(p_ids uuid[], p_reason text, p_actor uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0; v_auth uuid;
begin
  if p_actor is not null then perform set_config('app.audit_actor', p_actor::text, true); end if;
  for r in
    update app.ai_connections c set ended_at = now(), ended_reason = p_reason, ended_by = p_actor
      where c.id = any(p_ids) and c.ended_at is null
      returning c.id, c.entity_id, c.user_id, c.client_id, c.client_name
  loop
    select u.auth_user_id into v_auth from public.users u where u.id = r.user_id;
    if v_auth is not null then
      update auth.oauth_consents set revoked_at = now() where user_id = v_auth and client_id = r.client_id and revoked_at is null;
      delete from auth.sessions where user_id = v_auth and oauth_client_id = r.client_id;
    end if;
    insert into app.ai_activity (entity_id, user_id, by_user_id, connection_id, ai_app, kind, result, reason)
    values (r.entity_id, r.user_id, case when p_actor is distinct from r.user_id then p_actor end, r.id, r.client_name,
            'disconnected', 'done', p_reason);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Every live connection in one organisation, optionally of one user or one role.
create or replace function app.ai_end_where(p_entity uuid, p_user uuid, p_role uuid, p_reason text, p_actor uuid, p_only_refused boolean default false)
returns integer language sql security definer set search_path = '' as $$
  select app.ai_end(coalesce((
    select array_agg(c.id) from app.ai_connections c join public.users u on u.id = c.user_id
    where c.ended_at is null and c.entity_id = p_entity
      and (p_user is null or c.user_id = p_user)
      and (p_role is null or u.role_id = p_role)
      and (not p_only_refused or app.ai_refusal(u.id) is not null)), '{}'), p_reason, p_actor)
$$;
revoke all on function app.ai_end(uuid[], text, uuid), app.ai_end_where(uuid, uuid, uuid, text, uuid, boolean)
  from public, anon, authenticated;

-- A user deactivated, moved to a role without AI access, no longer the Super Admin, or whose
-- own switch goes Off: their connections end at once.
create or replace function app.ai_users_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_refusal text;
begin
  if not exists (select 1 from app.ai_connections c where c.user_id = new.id and c.ended_at is null) then return new; end if;
  v_refusal := app.ai_refusal(new.id);
  if v_refusal is not null then
    perform app.ai_end_where(new.entity_id, new.id, null,
      case v_refusal when 'role_off' then 'role_off' when 'user_off' then 'own_switch' when 'tenant_off' then 'tenant_off' else 'user_off' end,
      app.current_user_id());
  end if;
  return new;
end;
$$;
create trigger users_ai_changed after update of is_active, role_id, is_entity_admin, ai_access_on on public.users
  for each row execute function app.ai_users_changed();

create or replace function app.ai_roles_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.ai_assistant and not new.ai_assistant then
    perform app.ai_end_where(new.entity_id, null, new.id, 'role_off', app.current_user_id(), true);
  end if;
  return new;
end;
$$;
create trigger roles_ai_changed after update of ai_assistant on public.roles
  for each row execute function app.ai_roles_changed();

create or replace function app.ai_entities_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.ai_assistant_on and not new.ai_assistant_on then
    perform app.ai_end_where(new.id, null, null, 'tenant_off', app.current_user_id());
  end if;
  return new;
end;
$$;
create trigger entities_ai_changed after update of ai_assistant_on on public.entities
  for each row execute function app.ai_entities_changed();

-- §22.6: a Super Admin resetting a user's two-factor also ends that user's AI connections.
-- Same function as 20261212200000_admin_reset_two_factor.sql, one line added.
create or replace function public.admin_reset_two_factor(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_entity uuid;
  v_is_admin boolean := (select app.is_entity_admin());
  v_has_permission boolean := (select app.has_permission('users.manage'));
  v_target_entity uuid;
begin
  if not (select app.is_platform_admin()) and not v_is_admin and not v_has_permission then
    raise exception 'You do not have permission to reset two-factor authentication for this user'
      using errcode = '42501';
  end if;

  v_caller_entity := (select app.current_entity_id());

  select entity_id into v_target_entity from public.users where id = p_user_id;
  if v_target_entity is null or (v_target_entity is distinct from v_caller_entity and not (select app.is_platform_admin())) then
    raise exception 'User not found'
      using errcode = '42501';
  end if;

  update public.users
  set two_factor_totp_secret = null,
      two_factor_totp_confirmed_at = null,
      two_factor_on = false
  where id = p_user_id
    and entity_id = v_target_entity;

  delete from public.two_factor_backup_codes
  where user_id = p_user_id
    and entity_id = v_target_entity;

  perform app.ai_end_where(v_target_entity, p_user_id, null, 'two_factor_reset', app.current_user_id());
end;
$$;

revoke all on function public.admin_reset_two_factor(uuid) from public, anon;
grant execute on function public.admin_reset_two_factor(uuid) to authenticated;

-- ---------------------------------------------------------------- 8. connecting (the connect page)
-- Called by ShiftDesk's server (service role) from the connect page, after the user signed in
-- and passed a fresh two-factor step where their role needs one. p_auth_user is the signed-in
-- auth user, read from their verified session by the server. Refusals are recorded (§22.7).
-- p_commit false only checks (the page shows a refusal before the Allow button).
create or replace function public.ai_connection_open(p_auth_user uuid, p_client uuid, p_commit boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_entity uuid;
  v_reason text;
  v_name text;
  v_id uuid;
begin
  select u.id, u.entity_id into v_user, v_entity from public.users u where u.auth_user_id = p_auth_user;
  v_name := app.ai_client_name(p_client);
  v_reason := case when v_user is null then 'inactive' else app.ai_refusal(v_user) end;
  if v_reason is null and v_name is null then v_reason := 'unknown_app'; end if;
  if v_reason is null and not app.ai_rate_hit('ai_connect:' || v_user, 20, 600) then v_reason := 'rate_limited'; end if;
  if v_reason is not null then
    if v_entity is not null then
      insert into app.ai_activity (entity_id, user_id, ai_app, kind, result, reason)
      values (v_entity, v_user, coalesce(v_name, 'AI assistant'), 'refused', 'refused', v_reason);
    end if;
    return jsonb_build_object('ok', false, 'reason', v_reason);
  end if;
  if not coalesce(p_commit, true) then return jsonb_build_object('ok', true, 'ai_app', v_name); end if;
  perform set_config('app.audit_actor', v_user::text, true);
  select c.id into v_id from app.ai_connections c where c.user_id = v_user and c.client_id = p_client and c.ended_at is null;
  if v_id is null then
    insert into app.ai_connections (entity_id, user_id, client_id, client_name)
      values (v_entity, v_user, p_client, v_name) returning id into v_id;
  else
    update app.ai_connections set connected_at = now(), client_name = v_name where id = v_id;
  end if;
  insert into app.ai_activity (entity_id, user_id, connection_id, ai_app, kind, result)
  values (v_entity, v_user, v_id, v_name, 'connected', 'done');
  return jsonb_build_object('ok', true, 'ai_app', v_name, 'id', v_id);
end;
$$;

-- What the signed-in user's AI access looks like: the connect page, the AI Assistant page.
create or replace function public.my_ai_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid := (select app.current_user_id()); r record;
begin
  if v_user is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  select u.full_name, u.username, u.ai_access_on, u.is_entity_admin,
         coalesce(ro.name, case when u.is_entity_admin then 'Super Admin' end) as role_name,
         (u.is_entity_admin or coalesce(ro.ai_assistant, false)) as role_ok,
         coalesce(e.trade_name, e.legal_name) as entity_name, e.ai_assistant_on as tenant_on, app.plan_allows_ai(e.id) as plan_ok
    into r
    from public.users u join public.entities e on e.id = u.entity_id left join public.roles ro on ro.id = u.role_id
    where u.id = v_user;
  return jsonb_build_object(
    'user_name', r.full_name, 'username', r.username, 'role_name', r.role_name, 'organisation', r.entity_name,
    'tenant_on', r.tenant_on, 'plan_ok', r.plan_ok, 'role_ok', r.role_ok, 'user_on', r.ai_access_on,
    'refusal', app.ai_refusal(v_user),
    'connections', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'ai_app', c.client_name, 'connected_at', c.connected_at, 'last_used_at', c.last_used_at,
        'actions_7d', (select count(*) from app.ai_activity a where a.connection_id = c.id and a.kind = 'tool_called'
                         and a.occurred_at > now() - interval '7 days'))
      order by c.connected_at) from app.ai_connections c where c.user_id = v_user and c.ended_at is null), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------- 9. the switches
create or replace function public.set_ai_assistant_access(p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_entity uuid := (select app.current_entity_id()); v_before boolean;
begin
  if v_entity is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if app.via_ai_token() then perform app.ai_fail('not_through_ai', 'AI assistant settings can only be changed in ShiftDesk itself, not through an AI assistant.'); end if;
  if not app.has_permission('ai_assistant.manage') then perform app.ai_fail('forbidden', 'You do not have permission to change AI assistant access.'); end if;
  select ai_assistant_on into v_before from public.entities where id = v_entity;
  if coalesce(p_on, false) and not app.plan_allows_ai(v_entity) then
    perform app.ai_fail('ai_not_in_plan', 'Your plan does not include AI assistant access.');
  end if;
  if v_before is distinct from coalesce(p_on, false) then
    perform set_config('app.ai_write', 'on', true);
    update public.entities set ai_assistant_on = coalesce(p_on, false) where id = v_entity;
    perform set_config('app.ai_write', '', true);
  end if;
  return jsonb_build_object('ok', true, 'on', coalesce(p_on, false));
end;
$$;

-- Role Master: may users of this role connect an AI assistant (§22.5). Same rules as editing
-- the role on screen: roles.manage, not a built-in template role, not your own role, and no
-- role with permissions you do not hold (BUG-04), unless you are the Super Admin.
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
  if coalesce(p_on, false) and not (select ai_assistant_on from public.entities where id = v_entity) then
    perform app.ai_fail('tenant_off', 'AI assistant access is switched off for your organisation.');
  end if;
  if r.ai_assistant is distinct from coalesce(p_on, false) then
    perform set_config('app.ai_write', 'on', true);
    update public.roles set ai_assistant = coalesce(p_on, false) where id = p_role_id;
    perform set_config('app.ai_write', '', true);
  end if;
  return jsonb_build_object('ok', true, 'on', coalesce(p_on, false));
end;
$$;

create or replace function public.set_my_ai_access(p_on boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select app.current_user_id()); v_before boolean;
begin
  if v_user is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if app.via_ai_token() then perform app.ai_fail('not_through_ai', 'AI assistant settings can only be changed in ShiftDesk itself, not through an AI assistant.'); end if;
  select ai_access_on into v_before from public.users where id = v_user;
  if v_before is distinct from coalesce(p_on, false) then
    perform set_config('app.ai_write', 'on', true);
    update public.users set ai_access_on = coalesce(p_on, false) where id = v_user;
    perform set_config('app.ai_write', '', true);
  end if;
  return jsonb_build_object('ok', true, 'on', coalesce(p_on, false));
end;
$$;

-- Disconnect one connection (own, or anyone's with ai_assistant.manage), all of the caller's
-- own (p_scope 'mine'), or every one in the organisation (p_scope 'all').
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
    if v_owner <> v_user and not app.has_permission('ai_assistant.manage') then
      perform app.ai_fail('forbidden', 'You do not have permission to disconnect someone else''s AI assistant.');
    end if;
    n := app.ai_end(array[p_id], case when v_owner = v_user then 'own' else 'admin' end, v_user);
  elsif p_scope = 'mine' then
    n := app.ai_end_where(v_entity, v_user, null, 'own_all', v_user);
  elsif p_scope = 'all' then
    if not app.has_permission('ai_assistant.manage') then
      perform app.ai_fail('forbidden', 'You do not have permission to disconnect everyone''s AI assistant.');
    end if;
    n := app.ai_end_where(v_entity, null, null, 'admin_all', v_user);
  else
    perform app.ai_fail('invalid_request', 'Choose what to disconnect.');
  end if;
  return jsonb_build_object('ok', true, 'ended', n);
end;
$$;

-- Every live connection in the organisation (AI Assistant rule screen, ai_assistant.view).
create or replace function public.ai_connections_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_entity uuid := (select app.current_entity_id());
begin
  if v_entity is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if not app.has_permission('ai_assistant.view') then perform app.ai_fail('forbidden', 'You do not have permission to see AI connections.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'user_id', c.user_id, 'user_name', u.full_name,
      'role_name', coalesce(r.name, case when u.is_entity_admin then 'Super Admin' end), 'ai_app', c.client_name,
      'connected_at', c.connected_at, 'last_used_at', c.last_used_at) order by u.full_name, c.connected_at)
    from app.ai_connections c join public.users u on u.id = c.user_id left join public.roles r on r.id = u.role_id
    where c.entity_id = v_entity and c.ended_at is null), '[]'::jsonb);
end;
$$;

-- The organisation's AI Assistant screen state.
create or replace function public.ai_assistant_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_entity uuid := (select app.current_entity_id());
begin
  if v_entity is null then perform app.ai_fail('not_signed_in', 'Sign in again.'); end if;
  if not app.has_permission('ai_assistant.view') then perform app.ai_fail('forbidden', 'You do not have permission to see AI assistant settings.'); end if;
  return (select jsonb_build_object('on', e.ai_assistant_on, 'plan_ok', app.plan_allows_ai(e.id))
          from public.entities e where e.id = v_entity);
end;
$$;

-- ---------------------------------------------------------------- 10. tool calls (the /connect-ai endpoint)
-- Before each tool call, as the AI token: the gate, then a limit per user and per organisation
-- so an assistant stuck in a loop cannot slow ShiftDesk for others.
create or replace function public.ai_tool_begin()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select app.current_user_id());
  v_entity uuid := (select app.current_entity_id());
  v_client uuid := app.ai_client_id();
  v_id uuid;
begin
  if v_client is null or v_user is null then
    perform app.ai_fail('ai_access_ended', 'This AI connection has ended. Connect again from ShiftDesk.');
  end if;
  if not app.ai_rate_hit('ai_user:' || v_user, 60, 60) or not app.ai_rate_hit('ai_org:' || v_entity, 300, 60) then
    perform app.ai_fail('ai_rate_limited', 'Too many requests in a minute. Wait a moment and try again.');
  end if;
  update app.ai_connections set last_used_at = now()
    where user_id = v_user and client_id = v_client and ended_at is null
    returning id into v_id;
  return jsonb_build_object('connection', v_id);
end;
$$;

-- After each tool call: one AI Activity row. p_action is plain words ShiftDesk builds from
-- fixed templates (dates, record types and counts), never the AI's own words.
create or replace function public.ai_tool_log(p_tool text, p_action text, p_changed boolean, p_result text,
  p_record_type text default null, p_record_id text default null, p_link text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_client uuid := app.ai_client_id();
  c app.ai_connections;
begin
  if v_client is null or auth.uid() is null then perform app.ai_fail('ai_access_ended', 'This AI connection has ended.'); end if;
  -- auth.uid() rather than the gate, so a refusal is still recorded after access ended.
  select ac.* into c from app.ai_connections ac join public.users u on u.id = ac.user_id
    where u.auth_user_id = auth.uid() and ac.client_id = v_client
    order by (ac.ended_at is null) desc, ac.connected_at desc limit 1;
  if c.id is null then perform app.ai_fail('ai_access_ended', 'This AI connection has ended.'); end if;
  if coalesce(p_tool, '') !~ '^[a-z_]{2,40}$' or p_result not in ('done', 'refused')
     or char_length(coalesce(p_action, '')) not between 1 and 200 then
    perform app.ai_fail('invalid_request', 'Invalid AI Activity entry.');
  end if;
  insert into app.ai_activity (entity_id, user_id, connection_id, ai_app, kind, tool, action, changed, result, record_type, record_id, link)
  values (c.entity_id, c.user_id, c.id, c.client_name, 'tool_called', p_tool, left(p_action, 200), coalesce(p_changed, false), p_result,
          left(p_record_type, 40), left(p_record_id, 80),
          case when p_link ~ '^/app[A-Za-z0-9/_?=&.-]{0,200}$' then p_link end);
end;
$$;

-- ---------------------------------------------------------------- 11. AI Activity
-- One user's own (p_all false), or everyone's with ai_assistant.view (p_all true).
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
  if coalesce(p_all, false) and not app.has_permission('ai_assistant.view') then
    perform app.ai_fail('forbidden', 'You do not have permission to see everyone''s AI Activity.');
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

-- ---------------------------------------------------------------- 12. grants
revoke all on function public.ai_connection_open(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.ai_connection_open(uuid, uuid, boolean) to service_role;
revoke all on function public.my_ai_state(), public.set_ai_assistant_access(boolean), public.set_role_ai_assistant(uuid, boolean),
  public.set_my_ai_access(boolean), public.ai_disconnect(uuid, text), public.ai_connections_list(), public.ai_assistant_settings(),
  public.ai_tool_begin(), public.ai_tool_log(text, text, boolean, text, text, text, text),
  public.ai_activity(boolean, uuid, uuid, text, timestamptz, timestamptz, text, integer, integer) from public, anon;
grant execute on function public.my_ai_state(), public.set_ai_assistant_access(boolean), public.set_role_ai_assistant(uuid, boolean),
  public.set_my_ai_access(boolean), public.ai_disconnect(uuid, text), public.ai_connections_list(), public.ai_assistant_settings(),
  public.ai_tool_begin(), public.ai_tool_log(text, text, boolean, text, text, text, text),
  public.ai_activity(boolean, uuid, uuid, text, timestamptz, timestamptz, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------- 13. earlier consents
-- Before this migration /api/mcp accepted any token and had no connection record. A consent
-- given then would let Supabase skip ShiftDesk's connect page and hand out a token the gate
-- now refuses, so every earlier consent is withdrawn: the person connects again, once,
-- through the new page.
do $$
begin
  if to_regclass('auth.oauth_consents') is not null then
    execute 'update auth.oauth_consents set revoked_at = now() where revoked_at is null';
  end if;
end $$;

-- ---------------------------------------------------------------- 14. permission keys (§22.4, §8.5)
-- The Entity Super Admin holds every permission implicitly, so these are "Super Admin by
-- default" without granting them to any role. A tenant may give them to a role in Role Master.
insert into permissions (code, module, label, description, sort_order) values
  ('ai_assistant.view', 'AI Assistant', 'View AI assistant settings and AI Activity',
    'Open Settings → AI Assistant: the organisation switch, every connected AI app and everyone''s AI Activity.', 150),
  ('ai_assistant.manage', 'AI Assistant', 'Change AI assistant access',
    'Switch AI assistant access on or off for the organisation and disconnect anyone''s AI app.', 151)
on conflict (code) do nothing;
