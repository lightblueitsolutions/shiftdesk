-- BUG-15: 2,500 open check-ins where auto-checkout is off must not starve
-- the one row where it is on.
begin;

update public.entities set auto_checkout = '{"at": "23:00", "mode": "after_end", "enabled": false, "after_minutes": 120}' where id = 'e0000000-0000-0000-0000-000000000001';
update public.branches set auto_checkout = '{"at": "23:00", "mode": "after_end", "enabled": true, "after_minutes": 30}'
where id = 'b0000000-0000-0000-0000-00000000000b';

-- Branch A (off): 2,500 old open check-ins, one per day for Dr Two.
insert into public.shifts (entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
select 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a',
       current_date - 3000 + g, '09:00', '17:00', 'working', 'published', now()
from generate_series(0, 2499) g;
insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at,
  scheduled_in_at, scheduled_out_at, checkin_mode_used, status)
select s.entity_id, s.doctor_id, s.id, s.branch_id, s.shift_date, s.starts_at at time zone 'Asia/Kolkata',
  s.starts_at at time zone 'Asia/Kolkata', s.ends_at at time zone 'Asia/Kolkata', 'counter', 'present'
from public.shifts s where s.doctor_id = 'd0000000-0000-0000-0000-000000000002';

-- Branch B (on): one open check-in from yesterday.
insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
values ('5f000000-0000-0000-0000-000000001501', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000003',
        'b0000000-0000-0000-0000-00000000000b', current_date - 1, '09:00', '17:00', 'working', 'published', now());
insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at,
  scheduled_in_at, scheduled_out_at, checkin_mode_used, status)
select s.entity_id, s.doctor_id, s.id, s.branch_id, s.shift_date, s.starts_at at time zone 'Asia/Kolkata',
  s.starts_at at time zone 'Asia/Kolkata', s.ends_at at time zone 'Asia/Kolkata', 'counter', 'present'
from public.shifts s where s.id = '5f000000-0000-0000-0000-000000001501';

do $$
declare n int;
begin
  assert (select count(*) from public.attendance_records where actual_out_at is null and scheduled_out_at < now()) = 2501,
    'fixture: expected 2,501 open past check-ins';
  n := public.run_auto_checkout();
  assert n = 1, format('expected exactly the enabled row closed, got %s', n);
  assert (select auto_checked_out from public.attendance_records where shift_id = '5f000000-0000-0000-0000-000000001501'),
    'the enabled branch''s check-in was not closed';
end $$;

rollback;
