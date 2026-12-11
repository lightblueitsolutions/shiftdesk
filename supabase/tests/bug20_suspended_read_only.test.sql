-- BUG-20: a suspended clinic is read-only for signed-in users, except
-- attendance (clock in/out) and their own profile. Cron and other
-- service-role work is unaffected.
begin;

insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status)
values ('5f000000-0000-0000-0000-000000002001', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
        'b0000000-0000-0000-0000-00000000000a', current_date + 3, '09:00', '17:00', 'working', 'draft');

update public.entities set subscription_status = 'suspended' where id = 'e0000000-0000-0000-0000-000000000001';

select test.as_user('01');
do $$
begin
  -- Reads still work.
  assert (select count(*) from public.shifts where id = '5f000000-0000-0000-0000-000000002001') = 1,
    'a suspended admin could not read a shift';
  -- Changes are refused, through the table and through an RPC.
  assert test.sqlstate_of($q$ update public.shifts set start_time = '10:00'
    where id = '5f000000-0000-0000-0000-000000002001' $q$) = '42501', 'a suspended clinic could edit a shift';
  assert test.sqlstate_of($q$ insert into public.branches (entity_id, branch_code, full_name, short_name)
    values ('e0000000-0000-0000-0000-000000000001', 'ZZ', 'Test Z', 'Z') $q$) = '42501', 'a suspended clinic could add a branch';
  assert test.sqlstate_of($q$ select public.apply_leave('d0000000-0000-0000-0000-000000000001', 'casual',
    array[current_date + 20], 'x') $q$) = '42501', 'a suspended clinic could apply for leave';
  -- Their own profile still saves.
  assert test.sqlstate_of($q$ update public.users set full_name = full_name
    where id = '10000000-0000-0000-0000-000000000001' $q$) is null, 'a suspended user could not update their own profile';
  -- Attendance (clock in/out) still saves.
  assert test.sqlstate_of($q$ insert into public.attendance_records (entity_id, doctor_id, branch_id, shift_id, work_date,
    actual_in_at, checkin_mode_used)
    values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000a',
      '5f000000-0000-0000-0000-000000002001', current_date + 3, now(), 'counter') $q$) is distinct from '42501',
    'a suspended clinic could not record attendance';
end $$;

-- The service role (cron) is not blocked.
select test.as_service();
update public.shifts set start_time = '10:00' where id = '5f000000-0000-0000-0000-000000002001';

-- Active again: edits work.
update public.entities set subscription_status = 'active' where id = 'e0000000-0000-0000-0000-000000000001';
select test.as_user('01');
do $$
begin
  assert test.sqlstate_of($q$ update public.shifts set start_time = '11:00'
    where id = '5f000000-0000-0000-0000-000000002001' $q$) is null, 'an active clinic could not edit a shift';
end $$;

reset role;
rollback;
