-- BUG-11: withdrawing approved leave restores the right week of a rotation.
begin;

-- Dr Two: two-week rotation anchored on Sunday 29 Nov 2026. Tuesdays are
-- working at A in week 0 and a weekly off in week 1.
insert into public.shift_templates (id, entity_id, doctor_id, cycle_weeks, cycle_anchor)
values ('7e000000-0000-0000-0000-000000001101', 'e0000000-0000-0000-0000-000000000001',
        'd0000000-0000-0000-0000-000000000002', 2, '2026-11-29');
insert into public.shift_template_days (entity_id, template_id, week_index, day_of_week, branch_id, start_time, end_time, is_weekly_off) values
  ('e0000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000001101', 0, 2, 'b0000000-0000-0000-0000-00000000000a', '09:00', '17:00', false),
  ('e0000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000001101', 1, 2, null, null, null, true);

-- The shared week rule.
do $$
begin
  assert app.template_week_index(2, '2026-11-29', '2026-12-01') = 0, 'Tue 1 Dec should be week 0';
  assert app.template_week_index(2, '2026-11-29', '2026-12-08') = 1, 'Tue 8 Dec should be week 1';
  assert app.template_week_index(2, '2026-11-29', '2026-12-15') = 0, 'Tue 15 Dec should be week 0';
  assert app.template_week_index(2, '2026-11-29', '2026-11-24') = 1, 'a date before the anchor should wrap';
  assert app.template_week_index(1, '2026-11-29', '2026-12-08') = 0, 'non-rotating is always week 0';
end $$;

-- Approved leave on Tue 8 Dec (week 1) and Tue 15 Dec (week 0).
insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, day_type) values
  ('5f000000-0000-0000-0000-000000001108', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', null, '2026-12-08', 'leave'),
  ('5f000000-0000-0000-0000-000000001115', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', null, '2026-12-15', 'leave');
insert into public.leave_requests (id, entity_id, doctor_id, leave_type_code, status, days_count) values
  ('1e000000-0000-0000-0000-000000001101', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'casual', 'approved', 2);
insert into public.leave_request_dates (entity_id, request_id, doctor_id, leave_date, shift_id) values
  ('e0000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000001101', 'd0000000-0000-0000-0000-000000000002', '2026-12-08', '5f000000-0000-0000-0000-000000001108'),
  ('e0000000-0000-0000-0000-000000000001', '1e000000-0000-0000-0000-000000001101', 'd0000000-0000-0000-0000-000000000002', '2026-12-15', '5f000000-0000-0000-0000-000000001115');

select test.as_user('01');
select public.withdraw_leave('1e000000-0000-0000-0000-000000001101');

select test.as_service();
do $$
begin
  assert (select day_type from public.shifts where id = '5f000000-0000-0000-0000-000000001108') = 'weekly_off',
    'week-1 Tuesday did not come back as a weekly off';
  assert (select day_type::text || ' ' || start_time::text from public.shifts where id = '5f000000-0000-0000-0000-000000001115') = 'working 09:00:00',
    'week-0 Tuesday did not come back as working 09:00';
end $$;

-- generate_shifts still follows the rotation through the shared rule.
select test.as_user('01');
select public.generate_shifts('2026-12-22', '2026-12-29');
select test.as_service();
do $$
begin
  assert (select day_type from public.shifts where doctor_id = 'd0000000-0000-0000-0000-000000000002' and shift_date = '2026-12-22') = 'weekly_off',
    'generate_shifts: Tue 22 Dec (week 1) should be a weekly off';
  assert (select day_type from public.shifts where doctor_id = 'd0000000-0000-0000-0000-000000000002' and shift_date = '2026-12-29') = 'working',
    'generate_shifts: Tue 29 Dec (week 0) should be working';
end $$;

rollback;
