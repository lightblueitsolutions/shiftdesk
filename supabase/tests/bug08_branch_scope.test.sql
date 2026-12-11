-- BUG-08: roster, doctor and attendance writes respect branch scope, and
-- only a publisher can make a shift published.
begin;

-- Dr Self and Dr Two work at A; a new Dr Bee works only at B.
insert into public.doctors (id, entity_id, category_code, full_name, mobile, home_branch_id) values
  ('d0000000-0000-0000-0000-0000000000b1', 'e0000000-0000-0000-0000-000000000001', 'permanent', 'Dr Bee', '+919000000081',
   'b0000000-0000-0000-0000-00000000000b');
insert into public.doctor_branches (entity_id, doctor_id, branch_id) values
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000a'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a'),
  ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b');

-- One draft shift at A, one at B, one published at A.
insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
values
  ('5f000000-0000-0000-0000-000000000801', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-00000000000a', '2026-12-20', '09:00', '17:00', 'working', 'draft', null),
  ('5f000000-0000-0000-0000-000000000802', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000000b1',
   'b0000000-0000-0000-0000-00000000000b', '2026-12-20', '09:00', '17:00', 'working', 'draft', null),
  ('5f000000-0000-0000-0000-000000000803', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002',
   'b0000000-0000-0000-0000-00000000000a', '2026-12-21', '09:00', '17:00', 'working', 'published', now());

-- The roster generator reads doctors, so the scheduler needs to see them.
insert into public.role_permissions (entity_id, role_id, permission_code)
values ('e0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000006', 'doctors.view') on conflict do nothing;

-- Templates: Dr Two works Mondays at A, Dr Bee Mondays at B.
insert into public.shift_templates (id, entity_id, doctor_id) values
  ('7e000000-0000-0000-0000-000000000801', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002'),
  ('7e000000-0000-0000-0000-000000000802', 'e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000000b1');
insert into public.shift_template_days (entity_id, template_id, day_of_week, branch_id, start_time, end_time) values
  ('e0000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000801', 1, 'b0000000-0000-0000-0000-00000000000a', '09:00', '17:00'),
  ('e0000000-0000-0000-0000-000000000001', '7e000000-0000-0000-0000-000000000802', 1, 'b0000000-0000-0000-0000-00000000000b', '09:00', '17:00');

-- ---------------------------------------------------------------------------
-- Scheduler (Branch A, schedule.manage, no publish)
-- ---------------------------------------------------------------------------
select test.as_user('06');

do $$
declare n int;
begin
  assert test.sqlstate_of($q$ insert into public.shifts (entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type)
    values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000000b1', 'b0000000-0000-0000-0000-00000000000b',
            '2026-12-22', '09:00', '17:00', 'working') $q$) = '42501', 'scheduler inserted a Branch B shift';
  assert test.sqlstate_of($q$ update public.shifts set branch_id = 'b0000000-0000-0000-0000-00000000000b'
    where id = '5f000000-0000-0000-0000-000000000801' $q$) = '42501', 'scheduler moved a shift to Branch B';
  assert test.sqlstate_of($q$ insert into public.shifts (entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status, published_at)
    values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a',
            '2026-12-23', '09:00', '17:00', 'working', 'published', now()) $q$) = '42501', 'scheduler inserted a published shift';
  assert test.sqlstate_of($q$ update public.shifts set publish_status = 'published', published_at = now()
    where id = '5f000000-0000-0000-0000-000000000801' $q$) = '42501', 'scheduler published a draft';

  -- Branch B rows are invisible to update/delete.
  update public.shifts set start_time = '10:00' where id = '5f000000-0000-0000-0000-000000000802';
  get diagnostics n = row_count;
  assert n = 0, 'scheduler edited a Branch B shift';
  delete from public.shifts where id = '5f000000-0000-0000-0000-000000000802';
  get diagnostics n = row_count;
  assert n = 0, 'scheduler deleted a Branch B shift';

  -- Own branch, draft: fine.
  insert into public.shifts (entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type)
  values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000a',
          '2026-12-24', '09:00', '17:00', 'working');
  update public.shifts set start_time = '10:00' where id = '5f000000-0000-0000-0000-000000000801';
  get diagnostics n = row_count;
  assert n = 1, 'scheduler could not edit own-branch draft';

  -- generate_shifts only creates the in-scope Monday (Dr Two at A), not Dr Bee's.
  n := public.generate_shifts('2026-12-28', '2026-12-28');
  assert n = 1, format('generate_shifts created %s rows, expected 1', n);
end $$;

select test.as_service();
do $$
begin
  assert (select count(*) from public.shifts where shift_date = '2026-12-28'
          and doctor_id = 'd0000000-0000-0000-0000-0000000000b1') = 0, 'Branch B template row generated';
  assert (select count(*) from public.shifts where shift_date = '2026-12-28'
          and doctor_id = 'd0000000-0000-0000-0000-000000000002') = 1, 'Branch A template row missing';
end $$;

-- ---------------------------------------------------------------------------
-- Branch manager (Branch A, publish) can publish in A, not in B
-- ---------------------------------------------------------------------------
select test.as_user('04');
do $$
declare n int;
begin
  update public.shifts set publish_status = 'published', published_at = now()
  where id = '5f000000-0000-0000-0000-000000000801';
  get diagnostics n = row_count;
  assert n = 1, 'manager could not publish own-branch shift';

  update public.shifts set publish_status = 'published', published_at = now()
  where id = '5f000000-0000-0000-0000-000000000802';
  get diagnostics n = row_count;
  assert n = 0, 'manager published a Branch B shift';

  -- doctor_branches outside A refused; inside A fine.
  assert test.sqlstate_of($q$ insert into public.doctor_branches (entity_id, doctor_id, branch_id)
    values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000b') $q$)
    = '42501', 'manager linked a doctor to Branch B';

  -- A new doctor homed at B is refused; one with no home branch yet is fine.
  assert test.sqlstate_of($q$ insert into public.doctors (id, entity_id, category_code, full_name, mobile, home_branch_id)
    values ('d0000000-0000-0000-0000-0000000000b2', 'e0000000-0000-0000-0000-000000000001', 'permanent', 'Dr Bee Two',
            '+919000000082', 'b0000000-0000-0000-0000-00000000000b') $q$) = '42501', 'manager created a Branch B doctor';
  assert test.sqlstate_of($q$ insert into public.doctors (id, entity_id, category_code, full_name, mobile, home_branch_id)
    values ('d0000000-0000-0000-0000-0000000000a9', 'e0000000-0000-0000-0000-000000000001', 'on_call', 'Dr Floating',
            '+919000000083', null) $q$) is null, 'manager could not create a doctor with no home branch';

  -- A Branch B doctor can't be edited.
  update public.doctors set full_name = 'Dr Bee renamed' where id = 'd0000000-0000-0000-0000-0000000000b1';
  get diagnostics n = row_count;
  assert n = 0, 'manager edited a Branch B doctor';
  update public.doctors set full_name = 'Dr Two renamed' where id = 'd0000000-0000-0000-0000-000000000002';
  get diagnostics n = row_count;
  assert n = 1, 'manager could not edit own-branch doctor';
end $$;

-- ---------------------------------------------------------------------------
-- Attendance: the clerk (Branch A, timesheets.edit) can't write Branch B
-- ---------------------------------------------------------------------------
select test.as_user('03');
do $$
begin
  assert test.sqlstate_of($q$ insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at, checkin_mode_used, status)
    values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-0000000000b1', '5f000000-0000-0000-0000-000000000802',
            'b0000000-0000-0000-0000-00000000000b', '2026-12-20', '2026-12-20 03:30+00', 'counter', 'present') $q$)
    = '42501', 'clerk wrote Branch B attendance';
  assert test.sqlstate_of($q$ insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at, checkin_mode_used, status)
    values ('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', '5f000000-0000-0000-0000-000000000801',
            'b0000000-0000-0000-0000-00000000000a', '2026-12-20', '2026-12-20 03:30+00', 'counter', 'present') $q$)
    is null, 'clerk could not write Branch A attendance';
end $$;

rollback;
