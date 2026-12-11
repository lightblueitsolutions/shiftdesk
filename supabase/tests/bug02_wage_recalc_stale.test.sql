-- BUG-02: recalculating a month must not keep paying a doctor who no longer
-- has qualifying shifts. BUG-28: ot_days counts days, not shifts.
begin;

-- Dr Self (d…01) and Dr Two (d…02) each work 2 March shifts at Branch A.
-- Dr Two also has two OT shifts on the same day (BUG-28).
insert into public.shifts (id, entity_id, doctor_id, branch_id, shift_date, start_time, end_time, day_type)
select ('5f000000-0000-0000-0000-0000000002' || lpad(n::text, 2, '0'))::uuid,
       'e0000000-0000-0000-0000-000000000001', d::uuid, 'b0000000-0000-0000-0000-00000000000a', dt::date, st::time, et::time, 'working'
from (values
  (1, 'd0000000-0000-0000-0000-000000000001', '2026-03-02', '09:00', '13:00'),
  (2, 'd0000000-0000-0000-0000-000000000001', '2026-03-03', '09:00', '13:00'),
  (3, 'd0000000-0000-0000-0000-000000000002', '2026-03-04', '09:00', '13:00'),
  (4, 'd0000000-0000-0000-0000-000000000002', '2026-03-04', '14:00', '18:00')
) v(n, d, dt, st, et);

insert into public.attendance_records (entity_id, doctor_id, shift_id, branch_id, work_date, actual_in_at, actual_out_at,
  regular_minutes, ot_minutes, checkin_mode_used, status)
select s.entity_id, s.doctor_id, s.id, s.branch_id, s.shift_date, now(), now(), 240, 30, 'counter', 'present'
from public.shifts s where s.id::text like '5f000000-0000-0000-0000-0000000002%';

select test.as_user('01');
select public.calculate_wage_period('b0000000-0000-0000-0000-00000000000a', '2026-03-01');

do $$
declare v record;
begin
  select count(*) as n, sum(gross_professional_fee) as total into v from public.fee_calculations fc
  join public.wage_periods wp on wp.id = fc.wage_period_id where wp.period_month = '2026-03-01';
  assert v.n = 2, format('expected 2 fee rows, got %s', v.n);
  -- 4 shifts x 270 min x ₹600/h = ₹10,800
  assert v.total = 10800, format('expected 10800, got %s', v.total);
  -- BUG-28: Dr Two's two OT shifts are on one day.
  assert (select ot_days from public.fee_calculations where doctor_id = 'd0000000-0000-0000-0000-000000000002') = 1,
    'ot_days counts shifts, not days';
end $$;

-- Dr Two gets a manual adjustment; Dr Self gets none.
select test.as_service();
insert into public.fee_line_items (entity_id, fee_calculation_id, label, amount, kind)
select entity_id, id, 'Travel', 500, 'earning' from public.fee_calculations
where doctor_id = 'd0000000-0000-0000-0000-000000000002';

-- Reassign both of Dr Self's shifts to the on-call doctor, and switch Dr Two
-- off wage calculation. Then recalculate.
alter table public.attendance_records disable trigger attendance_identity_guard;
update public.shifts set doctor_id = 'd0000000-0000-0000-0000-000000000003'
where doctor_id = 'd0000000-0000-0000-0000-000000000001' and shift_date between '2026-03-01' and '2026-03-31';
alter table public.attendance_records enable trigger attendance_identity_guard;
update public.attendance_records a set doctor_id = s.doctor_id from public.shifts s where s.id = a.shift_id;
update public.doctors set wage_calc_enabled = false where id = 'd0000000-0000-0000-0000-000000000002';

select test.as_user('01');
select public.calculate_wage_period('b0000000-0000-0000-0000-00000000000a', '2026-03-01');

do $$
begin
  -- Dr Self has no qualifying shifts: the row stays but is zeroed.
  assert (select gross_professional_fee + effective_minutes + total_workable_days from public.fee_calculations
          where doctor_id = 'd0000000-0000-0000-0000-000000000001') = 0,
    'stale doctor still has a fee';
  -- Dr Two keeps the row for the manual adjustment, but the fee is zero.
  assert (select gross_professional_fee from public.fee_calculations where doctor_id = 'd0000000-0000-0000-0000-000000000002') = 0,
    'wage_calc_enabled=false doctor still paid a professional fee';
  assert (select effective_minutes from public.fee_calculations where doctor_id = 'd0000000-0000-0000-0000-000000000002') = 0,
    'stale doctor still has minutes';
  assert exists (select 1 from public.fee_line_items li join public.fee_calculations fc on fc.id = li.fee_calculation_id
                 where fc.doctor_id = 'd0000000-0000-0000-0000-000000000002'), 'manual adjustment was lost';
  -- On-call doctor now carries the reassigned shifts.
  assert (select gross_professional_fee from public.fee_calculations where doctor_id = 'd0000000-0000-0000-0000-000000000003') = 5400,
    'reassigned shifts not paid to the new doctor';
  -- Payroll professional-fee total = only doctors with qualifying shifts.
  assert (select sum(gross_professional_fee) from public.fee_calculations) = 5400, 'payroll total includes stale doctors';
end $$;

rollback;
