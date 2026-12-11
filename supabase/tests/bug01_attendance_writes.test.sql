-- BUG-01: a doctor must not be able to write attendance through the REST API.
-- Their own check-in/out goes through the server with the service role.
begin;

insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
values
  ('5f000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-00000000000a', '2026-11-02', '09:00', '17:00', 'working', 'published', now()),
  ('5f000000-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001',
   'b0000000-0000-0000-0000-00000000000a', '2026-11-03', '09:00', '17:00', 'working', 'published', now()),
  ('5f000000-0000-0000-0000-000000000003', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-00000000000a', '2026-11-03', '09:00', '17:00', 'working', 'published', now());

insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at, actual_out_at,
  regular_minutes, ot_minutes, checkin_mode_used, status)
values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000000001',
  'b0000000-0000-0000-0000-00000000000a', '2026-11-02', '2026-11-02 03:30+00', '2026-11-02 11:30+00', 480, 0, 'self', 'present');

-- 1. Doctor updates their own minutes: no row is visible to update.
select test.as_user('02');
do $$
declare n int;
begin
  update public.attendance_records set regular_minutes = 999, ot_minutes = 240, late_treatment = 'waived'
  where doctor_id = 'd0000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, format('doctor updated %s attendance rows', n);
end $$;

-- 2. Doctor inserts a self check-in row directly: refused by RLS.
do $$
begin
  assert test.sqlstate_of($q$
    insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at,
      regular_minutes, checkin_mode_used, status)
    values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000000002',
      'b0000000-0000-0000-0000-00000000000a', '2026-11-03', now(), 600, 'self', 'present')
  $q$) = '42501', 'doctor could insert a self attendance row';
end $$;

-- 3. Doctor cannot delete it either.
do $$
declare n int;
begin
  delete from public.attendance_records where doctor_id = 'd0000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 0, 'doctor deleted attendance';
end $$;

-- 4. A timesheets.edit holder can correct minutes on the same row…
select test.as_service();
select test.as_user('03');
do $$
declare n int;
begin
  update public.attendance_records set change_reason = 'fixed', regular_minutes = 470
  where shift_id = '5f000000-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  assert n = 1, 'timesheets.edit holder could not correct attendance';
end $$;

-- 5. …but cannot re-point the row at another shift or doctor.
do $$
begin
  assert test.sqlstate_of($q$
    update public.attendance_records set shift_id = '5f000000-0000-0000-0000-000000000003'
    where shift_id = '5f000000-0000-0000-0000-000000000001'
  $q$) = '42501', 'attendance moved to another shift';
  assert test.sqlstate_of($q$
    update public.attendance_records set doctor_id = 'd0000000-0000-0000-0000-000000000002'
    where shift_id = '5f000000-0000-0000-0000-000000000001'
  $q$) = '42501', 'attendance moved to another doctor';
end $$;

-- 6. Upserting the same row (what the counter's record() does) still works.
do $$
begin
  insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, regular_minutes, checkin_mode_used, status)
  values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000000001',
    'b0000000-0000-0000-0000-00000000000a', '2026-11-02', 465, 'counter', 'present')
  on conflict (shift_id) do update set regular_minutes = excluded.regular_minutes, shift_id = excluded.shift_id,
    doctor_id = excluded.doctor_id, branch_id = excluded.branch_id, work_date = excluded.work_date;
end $$;

-- 7. The service role (doctor's own check-in path) is unaffected.
select test.as_service();
do $$
begin
  insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at,
    regular_minutes, checkin_mode_used, status)
  values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '5f000000-0000-0000-0000-000000000002',
    'b0000000-0000-0000-0000-00000000000a', '2026-11-03', now(), 0, 'self', 'present');
end $$;

rollback;
