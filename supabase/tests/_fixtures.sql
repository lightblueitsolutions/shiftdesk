-- Shared fixtures for the SQL tests. Loaded once as postgres (auth.uid() is
-- null, so the guard triggers let it through). Every test then runs inside
-- begin ... rollback, so it can change anything here without affecting the
-- next test.
--
-- Fixed ids keep the tests readable:
--   entity      e0000000-…-01            org "Test Clinic", Asia/Kolkata
--   branches    b0…0a (Branch A), b0…0b (Branch B)
--   auth users / users (same last digits):
--     …01 admin       entity admin
--     …02 doctor      Dr Self — permanent doctor with a login, Branch A
--     …03 clerk       role Clerk: timesheets.view + timesheets.edit, Branch A
--     …04 manager     role Branch Manager: users.manage/view, roles.manage,
--                     schedule.*, timesheets.manage, leave.approve, requests.manage
--                     — no wage.*; assigned to Branch A only
--     …05 hr head     role HR Head: everything the manager has + wage.manage
--     …06 scheduler   role Scheduler: schedule.view/manage, no publish; Branch A only
--     …07 nobody      role Empty: no permissions at all
--   doctors     d0…01 Dr Self (user …02), d0…02 Dr Two (no login), d0…03 Dr On-Call

insert into public.entities (id, legal_name, shiftdesk_company_id, super_admin_email, timezone, org_id, subscription_tier)
values ('e0000000-0000-0000-0000-000000000001', 'Test Clinic LLP', 'TEST-001', 'admin@test.invalid', 'Asia/Kolkata', 1000000001, 'campus');

insert into public.branches (id, entity_id, short_name, full_name, branch_code) values
  ('b0000000-0000-0000-0000-00000000000a', 'e0000000-0000-0000-0000-000000000001', 'A', 'Branch A', 'BA'),
  ('b0000000-0000-0000-0000-00000000000b', 'e0000000-0000-0000-0000-000000000001', 'B', 'Branch B', 'BB');

insert into auth.users (id, email) select
  ('a0000000-0000-0000-0000-0000000000' || n)::uuid, 'u' || n || '@test.invalid'
from unnest(array['01','02','03','04','05','06','07']) n;

insert into public.roles (id, entity_id, name) values
  ('70000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', 'Test Clerk'),
  ('70000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001', 'Test Branch Manager'),
  ('70000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000001', 'Test HR Head'),
  ('70000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000001', 'Test Scheduler'),
  ('70000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000001', 'Test Empty');

insert into public.role_permissions (entity_id, role_id, permission_code)
select 'e0000000-0000-0000-0000-000000000001', r::uuid, c from (values
  ('70000000-0000-0000-0000-000000000003', array['timesheets.view','timesheets.edit']),
  ('70000000-0000-0000-0000-000000000004', array['users.view','users.manage','roles.view','roles.manage','schedule.view','schedule.manage','schedule.publish','timesheets.view','timesheets.manage','leave.view','leave.approve','requests.view','requests.manage','doctors.view','doctors.manage']),
  ('70000000-0000-0000-0000-000000000005', array['users.view','users.manage','roles.view','roles.manage','schedule.view','schedule.manage','schedule.publish','timesheets.view','timesheets.manage','leave.view','leave.approve','requests.view','requests.manage','doctors.view','doctors.manage','wage.view','wage.manage']),
  ('70000000-0000-0000-0000-000000000006', array['schedule.view','schedule.manage'])
) v(r, codes), unnest(v.codes) c;

insert into public.users (id, entity_id, auth_user_id, username, email, full_name, role_id, is_entity_admin) values
  ('10000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'admin', 'u01@test.invalid', 'Admin', null, true),
  ('10000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'drself', 'u02@test.invalid', 'Dr Self', null, false),
  ('10000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 'clerk', 'u03@test.invalid', 'Clerk', '70000000-0000-0000-0000-000000000003', false),
  ('10000000-0000-0000-0000-000000000004', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', 'manager', 'u04@test.invalid', 'Manager', '70000000-0000-0000-0000-000000000004', false),
  ('10000000-0000-0000-0000-000000000005', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000005', 'hrhead', 'u05@test.invalid', 'HR Head', '70000000-0000-0000-0000-000000000005', false),
  ('10000000-0000-0000-0000-000000000006', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000006', 'scheduler', 'u06@test.invalid', 'Scheduler', '70000000-0000-0000-0000-000000000006', false),
  ('10000000-0000-0000-0000-000000000007', 'e0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000007', 'nobody', 'u07@test.invalid', 'Nobody', '70000000-0000-0000-0000-000000000007', false);

insert into public.user_branches (entity_id, user_id, branch_id)
select 'e0000000-0000-0000-0000-000000000001', u::uuid, 'b0000000-0000-0000-0000-00000000000a'
from unnest(array['10000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000006']) u;

insert into public.doctors (id, entity_id, user_id, category_code, full_name, mobile, home_branch_id) values
  ('d0000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'permanent', 'Dr Self', '+919000000001', 'b0000000-0000-0000-0000-00000000000a'),
  ('d0000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', null, 'permanent', 'Dr Two', '+919000000002', 'b0000000-0000-0000-0000-00000000000a'),
  ('d0000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', null, 'on_call', 'Dr On-Call', '+919000000003', 'b0000000-0000-0000-0000-00000000000a');

insert into public.doctor_branch_rates (entity_id, doctor_id, branch_id, hourly_rate, effective_from)
select 'e0000000-0000-0000-0000-000000000001', d::uuid, 'b0000000-0000-0000-0000-00000000000a', 600, '2026-01-01'
from unnest(array['d0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000002','d0000000-0000-0000-0000-000000000003']) d;

-- Impersonation helpers for tests. `select test.as_user('04')` switches the
-- transaction to the authenticated role with that fixture user's JWT;
-- `select test.as_service()` goes back to a privileged caller with no JWT.
create schema if not exists test;
grant usage on schema test to authenticated, anon, service_role;

create or replace function test.as_user(p_suffix text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'a0000000-0000-0000-0000-0000000000' || p_suffix, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function test.as_service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

-- Runs p_sql and returns the SQLSTATE it raised, or null if it succeeded.
create or replace function test.sqlstate_of(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlstate;
end $$;

grant execute on all functions in schema test to authenticated, anon, service_role;
