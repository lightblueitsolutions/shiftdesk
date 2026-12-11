-- BUG-05: a shift with a recorded check-in can't lose or move its attendance.
begin;

insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type)
values
  ('5f000000-0000-0000-0000-000000000501', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-00000000000a', '2026-11-10', '09:00', '17:00', 'working'),
  ('5f000000-0000-0000-0000-000000000502', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-00000000000a', '2026-11-11', '09:00', '17:00', 'working');

-- 501 has a check-in (draft shift: self check-in doesn't need publishing).
insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at, checkin_mode_used, status)
values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000000501',
  'b0000000-0000-0000-0000-00000000000a', '2026-11-10', '2026-11-10 03:30+00', 'self', 'present');

select test.as_user('04'); -- branch manager with schedule.manage

do $$
begin
  assert test.sqlstate_of($q$ update public.shifts set branch_id = 'b0000000-0000-0000-0000-00000000000b'
    where id = '5f000000-0000-0000-0000-000000000501' $q$) = '23503', 'branch moved under a check-in';
  assert test.sqlstate_of($q$ update public.shifts set day_type = 'off_day', branch_id = null, start_time = null, end_time = null
    where id = '5f000000-0000-0000-0000-000000000501' $q$) = '23503', 'worked shift switched to off';
  assert test.sqlstate_of($q$ update public.shifts set doctor_id = 'd0000000-0000-0000-0000-000000000002'
    where id = '5f000000-0000-0000-0000-000000000501' $q$) = '23503', 'worked shift reassigned';
  assert test.sqlstate_of($q$ delete from public.shifts where id = '5f000000-0000-0000-0000-000000000501' $q$) = '23503',
    'draft shift with check-in deleted';
end $$;

-- Times may still change on a worked shift; the app recomputes the minutes.
do $$
declare n int;
begin
  update public.shifts set start_time = '09:00', end_time = '13:00' where id = '5f000000-0000-0000-0000-000000000501';
  get diagnostics n = row_count;
  assert n = 1, 'time change refused';
  -- A shift without a check-in is unaffected.
  update public.shifts set day_type = 'off_day', branch_id = null, start_time = null, end_time = null
  where id = '5f000000-0000-0000-0000-000000000502';
  delete from public.shifts where id = '5f000000-0000-0000-0000-000000000502';
end $$;

-- The service role can still repair data.
select test.as_service();
delete from public.shifts where id = '5f000000-0000-0000-0000-000000000501';

rollback;
