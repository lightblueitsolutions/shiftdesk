-- BUG-17: days already off don't count towards the leave quota.
begin;

update public.doctors set casual_leave_quota = 2 where id = 'd0000000-0000-0000-0000-000000000002';
-- Sat 6 Mar 2027 working, Sun 7 Mar a weekly off, Mon 8 Mar not rostered yet
-- but a working day in the template.
insert into public.shifts (entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a', '2027-03-06', '09:00', '17:00', 'working'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', null, '2027-03-07', null, null, 'weekly_off');
insert into public.shift_templates (id, entity_id, doctor_id)
values ('7e000000-0000-0000-0000-000000001701', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002');
insert into public.shift_template_days (entity_id, template_id, day_of_week, branch_id, start_time, end_time, is_weekly_off) values
  ('e0000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000001701', 1, 'b0000000-0000-0000-0000-00000000000a', '09:00', '17:00', false),
  ('e0000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000001701', 2, null, null, null, true);

select test.as_user('01');
do $$
declare v_id uuid;
begin
  v_id := public.apply_leave('d0000000-0000-0000-0000-000000000002', 'casual', array['2027-03-06', '2027-03-07', '2027-03-08']::date[], 'Family');
  assert (select days_count from public.leave_requests where leave_requests.id = v_id) = 2, 'Sunday off was counted';
  assert not (select is_over_quota from public.leave_requests where leave_requests.id = v_id), 'flagged over quota at 2 of 2';
  assert (select count(*) from public.leave_request_dates where request_id = v_id) = 3, 'the whole range should be kept';
  assert (select count(*) from public.leave_request_dates where request_id = v_id and not counts_toward_quota) = 1,
    'Sunday should be marked as not counting';

  -- Tue 9 Mar is a template weekly off: a request for it alone is refused.
  assert test.sqlstate_of($q$ select public.apply_leave('d0000000-0000-0000-0000-000000000002', 'casual',
    array['2027-03-09']::date[], null) $q$) = '22023', 'leave on a day already off was accepted';

  -- Wed 10 Mar is a working day with nothing rostered: it counts, and is the third day.
  v_id := public.apply_leave('d0000000-0000-0000-0000-000000000002', 'casual', array['2027-03-10']::date[], null);
  assert (select is_over_quota from public.leave_requests where leave_requests.id = v_id), 'third day should be over quota';
end $$;

rollback;
