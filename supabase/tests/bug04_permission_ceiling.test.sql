-- BUG-04: no non-admin can create, edit or take over an account with more
-- power than themselves. Manager (…04) lacks wage.*; HR Head (…05) has it.
begin;

select test.as_user('04');

do $$
begin
  -- Assign a role containing wage.manage (HR Head role) to a new user.
  assert test.sqlstate_of($q$
    insert into public.users (entity_id, username, email, full_name, role_id)
    values ('e0000000-0000-0000-0000-000000000001', 'sneaky', 'sneaky@test.invalid', 'Sneaky', '70000000-0000-0000-0000-000000000005')
  $q$) = '42501', 'manager created a user with a role above their own';

  -- Promote the scheduler to HR Head.
  assert test.sqlstate_of($q$
    update public.users set role_id = '70000000-0000-0000-0000-000000000005' where id = '10000000-0000-0000-0000-000000000006'
  $q$) = '42501', 'manager promoted a user above their own role';

  -- Set own is_approver.
  assert test.sqlstate_of($q$
    update public.users set is_approver = true where id = '10000000-0000-0000-0000-000000000004'
  $q$) = '42501', 'manager made themselves an approver';

  -- Touch the more senior HR Head at all (e.g. the password-reset flag).
  assert test.sqlstate_of($q$
    update public.users set must_change_password = true where id = '10000000-0000-0000-0000-000000000005'
  $q$) = '42501', 'manager edited a more senior user';

  -- Deactivate or delete the HR Head.
  assert test.sqlstate_of($q$
    update public.users set is_active = false where id = '10000000-0000-0000-0000-000000000005'
  $q$) = '42501', 'manager deactivated a more senior user';
  assert test.sqlstate_of($q$
    delete from public.users where id = '10000000-0000-0000-0000-000000000005'
  $q$) = '42501', 'manager deleted a more senior user';

  -- Add a role_permissions row with a permission they lack.
  assert test.sqlstate_of($q$
    insert into public.role_permissions (entity_id, role_id, permission_code)
    values ('e0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000003', 'wage.manage')
  $q$) = '42501', 'manager granted a permission they lack';

  -- Give themselves Branch B.
  assert test.sqlstate_of($q$
    insert into public.user_branches (entity_id, user_id, branch_id)
    values ('e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-00000000000b')
  $q$) = '42501', 'manager added a branch to themselves';

  -- Give the scheduler Branch B, which the manager doesn't have.
  assert test.sqlstate_of($q$
    insert into public.user_branches (entity_id, user_id, branch_id)
    values ('e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000006', 'b0000000-0000-0000-0000-00000000000b')
  $q$) = '42501', 'manager linked a user to a branch they do not have';

  assert not public.can_grant_role('70000000-0000-0000-0000-000000000005'), 'can_grant_role says yes to a senior role';
  assert public.can_grant_role('70000000-0000-0000-0000-000000000006'), 'can_grant_role refuses a junior role';
  -- The clerk role has timesheets.edit, which the manager lacks: not grantable.
  assert not public.can_grant_role('70000000-0000-0000-0000-000000000003'), 'can_grant_role ignores a missing permission';
  assert not public.can_manage_user('10000000-0000-0000-0000-000000000005'), 'can_manage_user says yes to a senior user';
end $$;

-- What the manager legitimately does still works.
do $$
begin
  insert into public.users (entity_id, username, email, full_name, role_id)
  values ('e0000000-0000-0000-0000-000000000001', 'newclerk', 'newclerk@test.invalid', 'New Clerk', '70000000-0000-0000-0000-000000000006');
  update public.users set full_name = 'Scheduler Renamed', role_id = '70000000-0000-0000-0000-000000000007'
  where id = '10000000-0000-0000-0000-000000000006';
  insert into public.user_branches (entity_id, user_id, branch_id)
  select 'e0000000-0000-0000-0000-000000000001', id, 'b0000000-0000-0000-0000-00000000000a' from public.users where username = 'newclerk';
  delete from public.users where username = 'newclerk';
end $$;

-- An entity admin is unrestricted.
select test.as_service();
select test.as_user('01');
do $$
begin
  update public.users set role_id = '70000000-0000-0000-0000-000000000005', is_approver = true
  where id = '10000000-0000-0000-0000-000000000004';
  insert into public.user_branches (entity_id, user_id, branch_id)
  values ('e0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'b0000000-0000-0000-0000-00000000000b');
end $$;

rollback;
