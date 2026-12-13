-- §22 AI connector: defaults, connecting, the gate on every statement, tenant walls, every
-- way access ends, the "via AI assistant" audit mark, own vs all AI Activity, two apps.
-- Since 20261213200000 there is no organisation switch: a role's one "AI assistant (MCP)" tick
-- and the user's own switch (Off by default) decide, with the plan lock on the role tick.
begin;

-- Two registered AI apps and a second organisation with one user.
insert into auth.oauth_clients (id, client_name) values
  ('c0000000-0000-0000-0000-000000000001', 'Claude'),
  ('c0000000-0000-0000-0000-000000000002', 'ChatGPT');
insert into public.entities (id, legal_name, shiftdesk_company_id, super_admin_email, timezone, org_id, subscription_tier)
values ('e0000000-0000-0000-0000-000000000002', 'Other Clinic LLP', 'TEST-002', 'b@test.invalid', 'Asia/Kolkata', 1000000002, 'campus');
insert into auth.users (id, email) values ('a0000000-0000-0000-0000-000000000091', 'u91@test.invalid');
insert into public.users (id, entity_id, auth_user_id, username, email, full_name, is_entity_admin, ai_access_on)
values ('10000000-0000-0000-0000-000000000091', 'e0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000091', 'otheradmin', 'u91@test.invalid', 'Other Admin', true, true);

-- An AI token: the user's auth id, a live Supabase session for that app, and its client_id.
create or replace function pg_temp.as_ai(p_suffix text, p_client text) returns void language plpgsql as $$
declare v_session uuid;
begin
  execute 'reset role';
  select id into v_session from auth.sessions
    where user_id = ('a0000000-0000-0000-0000-0000000000' || p_suffix)::uuid and oauth_client_id = ('c0000000-0000-0000-0000-00000000000' || p_client)::uuid;
  if v_session is null then
    insert into auth.sessions (user_id, oauth_client_id)
    values (('a0000000-0000-0000-0000-0000000000' || p_suffix)::uuid, ('c0000000-0000-0000-0000-00000000000' || p_client)::uuid)
    returning id into v_session;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', 'a0000000-0000-0000-0000-0000000000' || p_suffix,
    'role', 'authenticated', 'session_id', v_session, 'client_id', 'c0000000-0000-0000-0000-00000000000' || p_client)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.as_ai(text, text) to authenticated;

-- Runs p_sql and returns the hint (our refusal code) it raised, or null.
create or replace function pg_temp.hint_of(p_sql text) returns text language plpgsql as $$
declare v text;
begin
  execute p_sql;
  return null;
exception when others then
  get stacked diagnostics v = pg_exception_hint;
  return coalesce(nullif(v, ''), sqlstate);
end $$;
grant execute on function pg_temp.hint_of(text) to authenticated;

-- ------------------------------------------------------------ defaults
do $$ begin
  assert not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'entities'
                     and column_name = 'ai_assistant_on'), 'there is no organisation switch';
  assert to_regprocedure('public.set_ai_assistant_access(boolean)') is null, 'nor its function';
  assert not exists (select 1 from public.roles where ai_assistant), 'every role starts at No';
  assert not exists (select 1 from public.users where ai_access_on), 'every user''s own switch starts Off, even when inserted On';
  assert not exists (select 1 from public.permissions where module = 'AI Assistant' or code like 'ai\_%' or code like 'mcp.%'),
    'Role Master''s permission list has no AI entry: the role''s own tick is the only one';
end $$;
insert into public.roles (id, entity_id, name, ai_assistant)
values ('70000000-0000-0000-0000-000000000099', 'e0000000-0000-0000-0000-000000000001', 'Copied', true);
do $$ begin
  assert not (select ai_assistant from public.roles where id = '70000000-0000-0000-0000-000000000099'), 'a new or copied role starts at No';
end $$;
-- The other organisation's Super Admin switches their own on (for the wall test below).
update public.users set ai_access_on = true where id = '10000000-0000-0000-0000-000000000091';

-- The switches cannot be written directly, even by the Super Admin.
select test.as_user('01');
do $$ begin
  assert test.sqlstate_of($q$update public.roles set ai_assistant = true where id = '70000000-0000-0000-0000-000000000004'$q$) = '42501', 'role switch only through its function';
  assert test.sqlstate_of($q$update public.users set ai_access_on = true where id = '10000000-0000-0000-0000-000000000004'$q$) = '42501', 'nobody switches another person''s own AI switch';
end $$;

-- ------------------------------------------------------------ connecting is refused until the role and the user's own switch allow it
select test.as_service();
do $$ begin
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001') ->> 'reason' = 'role_off', 'role No refuses';
  assert exists (select 1 from app.ai_activity where user_id = '10000000-0000-0000-0000-000000000004' and kind = 'refused' and reason = 'role_off'), 'a refusal is recorded';
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000009') ->> 'reason' = 'role_off', 'refusal order: role before app';
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001') ->> 'reason' = 'user_off',
    'the Super Admin has it by role, but their own switch starts Off';
end $$;
select test.as_user('01');
do $$ declare s jsonb := public.my_ai_state(); begin
  assert (s ->> 'role_ok')::boolean and not (s ->> 'user_on')::boolean and s ->> 'refusal' = 'user_off', 'the Super Admin sees their own switch, Off';
  assert not s ? 'tenant_on';
end $$;
select public.set_my_ai_access(true);
select test.as_service();
do $$ begin
  assert (public.ai_connection_open('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001') ->> 'ok')::boolean, 'the Super Admin may always connect once their own switch is On';
end $$;

-- The plan lock sits on the role tick (§22.4): refused when the plan lacks AI, and nobody connects.
update public.plans set ai_assistant = false where tier = (select subscription_tier from public.entities where id = 'e0000000-0000-0000-0000-000000000001');
select test.as_user('01');
do $$ begin
  assert pg_temp.hint_of($q$select public.set_role_ai_assistant('70000000-0000-0000-0000-000000000004', true)$q$) = 'ai_not_in_plan', 'the plan lock refuses the tick';
  assert not (public.ai_assistant_settings() ->> 'plan_ok')::boolean;
end $$;
select test.as_service();
do $$ begin
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002') ->> 'reason' = 'plan', 'a plan without AI refuses even the Super Admin';
end $$;
update public.plans set ai_assistant = true where tier = (select subscription_tier from public.entities where id = 'e0000000-0000-0000-0000-000000000001');

select test.as_user('04');
do $$ begin
  assert pg_temp.hint_of($q$select public.set_role_ai_assistant('70000000-0000-0000-0000-000000000004', true)$q$) = 'own_role', 'not your own role';
  assert pg_temp.hint_of($q$select public.set_role_ai_assistant('70000000-0000-0000-0000-000000000005', true)$q$) = 'outranked', 'not a role above you';
end $$;
select test.as_user('01');
select public.set_role_ai_assistant('70000000-0000-0000-0000-000000000004', true);
select public.set_role_ai_assistant('70000000-0000-0000-0000-000000000003', true);

select test.as_service();
do $$ begin
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001') ->> 'reason' = 'user_off', 'role ticked, own switch still Off';
end $$;
select test.as_user('04');
select public.set_my_ai_access(true);
select test.as_user('03');
select public.set_my_ai_access(true);

select test.as_service();
do $$ begin
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000009') ->> 'reason' = 'unknown_app', 'an unregistered app is refused';
  assert (public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001') ->> 'ok')::boolean, 'connects once every switch allows it';
  assert (select count(*) from app.ai_connections where user_id = '10000000-0000-0000-0000-000000000004' and ended_at is null) = 1;
  assert exists (select 1 from public.audit_logs where table_name = 'ai_connections' and action = 'insert'
                 and actor_user_id = '10000000-0000-0000-0000-000000000004' and context = 'Claude'), 'connecting shows in the Audit Trail';
end $$;
-- The user connects a second app: two connections.
select public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000002');

-- ------------------------------------------------------------ the gate
select pg_temp.as_ai('04', '1');
do $$ begin
  assert app.current_user_id() = '10000000-0000-0000-0000-000000000004', 'a live connection acts as the user';
  assert (select count(*) from public.doctors) > 0, 'and reads what the user reads';
  assert pg_temp.hint_of('select public.set_my_ai_access(false)') = 'not_through_ai', 'switches never change through AI';
  assert pg_temp.hint_of($q$select public.ai_disconnect(null, 'mine')$q$) = 'not_through_ai';
  assert pg_temp.hint_of('select public.ai_activity()') = 'not_through_ai';
end $$;
select public.ai_tool_begin();
select public.ai_tool_log('roster', 'Viewed roster 2026-12-14 to 2026-12-20', false, 'done', null, null, '/app/schedule');
-- A change made through the AI carries its name in the trail.
update public.doctors set mobile = '+919000000099' where id = 'd0000000-0000-0000-0000-000000000002';
select test.as_service();
do $$ begin
  assert exists (select 1 from public.audit_logs where table_name = 'doctors' and field_name = 'mobile'
                 and via_ai = 'Claude' and actor_user_id = '10000000-0000-0000-0000-000000000004'), 'audit row says via AI assistant (Claude)';
end $$;

select pg_temp.as_ai('03', '1');
do $$ begin
  assert app.current_user_id() is null, 'a user who never connected this app gets nothing';
  assert (select count(*) from public.doctors) = 0;
end $$;

-- Tenant wall: the other organisation's Super Admin connected, and sees only their own organisation.
select test.as_service();
select public.ai_connection_open('a0000000-0000-0000-0000-000000000091', 'c0000000-0000-0000-0000-000000000001');
select pg_temp.as_ai('91', '1');
do $$ begin
  assert app.current_user_id() = '10000000-0000-0000-0000-000000000091';
  assert (select count(*) from public.users where entity_id = 'e0000000-0000-0000-0000-000000000001') = 0, 'organisation B cannot read organisation A';
  assert (select count(*) from public.doctors) = 0;
end $$;
select test.as_user('91');
do $$ begin
  assert (select jsonb_array_length(public.ai_activity(true))) = 1, 'B''s AI Activity holds only B''s connection';
  assert jsonb_array_length(public.ai_connections_list()) = 1;
end $$;

-- ------------------------------------------------------------ two apps, two cards; own vs all AI Activity
select test.as_user('04');
do $$ declare s jsonb := public.my_ai_state(); begin
  assert jsonb_array_length(s -> 'connections') = 2, 'two connections show as two cards';
  assert s ->> 'refusal' is null;
  assert (select bool_and(x ->> 'user_id' = '10000000-0000-0000-0000-000000000004') from jsonb_array_elements(public.ai_activity()) x), 'own AI Activity only';
  assert exists (select 1 from jsonb_array_elements(public.ai_activity()) x where x ->> 'kind' = 'tool_called' and x ->> 'tool' = 'roster');
  assert pg_temp.hint_of('select public.ai_activity(true)') = 'forbidden', 'everyone''s is the Super Admin''s';
  assert pg_temp.hint_of('select public.ai_connections_list()') = 'forbidden';
  assert pg_temp.hint_of('select public.ai_assistant_settings()') = 'forbidden';
end $$;
select test.as_user('01');
do $$ begin
  assert exists (select 1 from jsonb_array_elements(public.ai_activity(true)) x where x ->> 'user_id' = '10000000-0000-0000-0000-000000000004'), 'Super Admin sees everyone';
  assert exists (select 1 from jsonb_array_elements(public.ai_activity(true)) x where x ->> 'user_id' = '10000000-0000-0000-0000-000000000001');
  assert (select bool_and(x ->> 'user_id' = '10000000-0000-0000-0000-000000000004')
          from jsonb_array_elements(public.ai_activity(true, '10000000-0000-0000-0000-000000000004')) x), 'and one user at a time';
  assert not exists (select 1 from jsonb_array_elements(public.ai_activity(true)) x where x ->> 'user_id' = '10000000-0000-0000-0000-000000000091'), 'never another organisation''s';
  assert jsonb_array_length(public.ai_connections_list()) = 3;
end $$;

-- ------------------------------------------------------------ every way access ends stops the token at once
-- 1. Disconnect one app (own).
select test.as_service();
select set_config('t.cid', (select id::text from app.ai_connections where user_id = '10000000-0000-0000-0000-000000000004' and client_id = 'c0000000-0000-0000-0000-000000000002' and ended_at is null), true);
select test.as_user('04');
select public.ai_disconnect(current_setting('t.cid')::uuid);
select test.as_service();
do $$ begin
  assert not exists (select 1 from auth.sessions where user_id = 'a0000000-0000-0000-0000-000000000004' and oauth_client_id = 'c0000000-0000-0000-0000-000000000002'), 'its sessions are deleted';
end $$;
select pg_temp.as_ai('04', '2');
do $$ begin assert app.current_user_id() is null, 'own Disconnect stops that app'; end $$;
select pg_temp.as_ai('04', '1');
do $$ begin assert app.current_user_id() is not null, 'the other app keeps working'; end $$;
select test.as_service();
do $$ begin
  assert (select ended_reason from app.ai_connections where user_id = '10000000-0000-0000-0000-000000000004' and client_id = 'c0000000-0000-0000-0000-000000000002') = 'own';
end $$;

-- 2. My AI access Off.
select test.as_user('04');
select public.set_my_ai_access(false);
select pg_temp.as_ai('04', '1');
do $$ begin assert app.current_user_id() is null, 'My AI access Off stops it'; end $$;
select test.as_service();
do $$ begin
  assert (select ended_reason from app.ai_connections where user_id = '10000000-0000-0000-0000-000000000004' and client_id = 'c0000000-0000-0000-0000-000000000001') = 'own_switch';
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001') ->> 'reason' = 'user_off';
end $$;
select test.as_user('04');
select public.set_my_ai_access(true);
do $$ begin assert jsonb_array_length(public.my_ai_state() -> 'connections') = 0, 'switching On does not reconnect'; end $$;

-- 3. Role set to No.
select test.as_service();
select set_config('t.cid', public.ai_connection_open('a0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000001') ->> 'id', true);
select test.as_user('01');
select public.set_role_ai_assistant('70000000-0000-0000-0000-000000000004', false);
select pg_temp.as_ai('04', '1');
do $$ begin assert app.current_user_id() is null, 'role No stops it'; end $$;
select test.as_service();
do $$ begin
  assert (select ended_reason from app.ai_connections where id = current_setting('t.cid')::uuid) = 'role_off';
end $$;

-- 4. Moved to a role without AI access; 5. deactivated; 6. two-factor reset; 7. Disconnect by an administrator.
select set_config('t.cid', public.ai_connection_open('a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001') ->> 'id', true);
update public.users set role_id = '70000000-0000-0000-0000-000000000007' where id = '10000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select ended_reason from app.ai_connections where id = current_setting('t.cid')::uuid) = 'role_off', 'moving role ends it';
end $$;
update public.users set role_id = '70000000-0000-0000-0000-000000000003' where id = '10000000-0000-0000-0000-000000000003';
select set_config('t.cid', public.ai_connection_open('a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001') ->> 'id', true);
update public.users set is_active = false where id = '10000000-0000-0000-0000-000000000003';
do $$ begin
  assert (select ended_reason from app.ai_connections where id = current_setting('t.cid')::uuid) = 'user_off', 'deactivating ends it';
end $$;
update public.users set is_active = true where id = '10000000-0000-0000-0000-000000000003';
select set_config('t.cid', public.ai_connection_open('a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001') ->> 'id', true);
select test.as_user('01');
select public.admin_reset_two_factor('10000000-0000-0000-0000-000000000003');
select pg_temp.as_ai('03', '1');
do $$ begin assert app.current_user_id() is null, 'two-factor reset stops it'; end $$;
select test.as_service();
do $$ begin
  assert (select ended_reason from app.ai_connections where id = current_setting('t.cid')::uuid) = 'two_factor_reset';
end $$;
select set_config('t.cid', public.ai_connection_open('a0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000001') ->> 'id', true);
select test.as_user('04');
do $$ begin
  assert pg_temp.hint_of($q$select public.ai_disconnect(current_setting('t.cid')::uuid)$q$) = 'forbidden',
    'no Disconnect of someone else''s unless Super Admin';
end $$;
select test.as_user('01');
select public.ai_disconnect(current_setting('t.cid')::uuid);
select test.as_service();
do $$ begin
  assert (select ended_reason from app.ai_connections where id = current_setting('t.cid')::uuid) = 'admin';
  assert exists (select 1 from app.ai_activity where user_id = '10000000-0000-0000-0000-000000000003' and kind = 'disconnected'
                 and by_user_id = '10000000-0000-0000-0000-000000000001'), 'shows who disconnected it';
end $$;

-- 8. Disconnect all by the Super Admin ends everyone's in the organisation, and no other.
select test.as_user('01');
select public.ai_disconnect(null, 'all');
select pg_temp.as_ai('01', '1');
do $$ begin assert app.current_user_id() is null, 'Disconnect all stops even the Super Admin''s'; end $$;
select test.as_service();
do $$ begin
  assert not exists (select 1 from app.ai_connections where entity_id = 'e0000000-0000-0000-0000-000000000001' and ended_at is null);
  assert (select ended_reason from app.ai_connections where user_id = '10000000-0000-0000-0000-000000000001') = 'admin_all';
  assert exists (select 1 from app.ai_connections where entity_id = 'e0000000-0000-0000-0000-000000000002' and ended_at is null), 'the other organisation is untouched';
end $$;

-- ------------------------------------------------------------ AI Activity is append-only; connecting is rate limited
select test.as_service();
do $$ begin
  assert test.sqlstate_of('update app.ai_activity set action = $x$x$x$') = '42501', 'AI Activity cannot be changed';
  assert test.sqlstate_of('delete from app.ai_activity') = '42501', 'nor deleted';
  for i in 1..20 loop perform public.ai_connection_open('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', false); end loop;
  assert public.ai_connection_open('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', false) ->> 'reason' = 'rate_limited', 'connecting is rate limited';
end $$;

-- The connect function is for the server only.
select test.as_user('01');
do $$ begin
  assert test.sqlstate_of($q$select public.ai_connection_open('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001')$q$) = '42501', 'not callable by a signed-in user';
end $$;

rollback;
