-- BUG-02 (audit 11 Dec 2026): recalculating a month kept paying doctors who
-- no longer qualify. calculate_wage_period only upserted the doctors it found
-- this time; a doctor whose shifts were all reassigned, or whose
-- wage_calc_enabled was switched off, kept last run's minutes and fee, which
-- refresh_fee_totals re-totalled, Lock froze and YTD reported.
--
-- BUG-28: ot_days counted OT shifts, not OT days.
--
-- Copied from the latest definition (20261210200000_tds_oncall_toggle.sql,
-- identical to production on 11 Dec 2026); only the two marked blocks change.

create or replace function public.calculate_wage_period(p_branch_id uuid, p_month date, p_lock boolean default false)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entity uuid := app.current_entity_id();
  v_month date := date_trunc('month', p_month)::date;
  v_next date := (date_trunc('month', p_month) + interval '1 month')::date;
  v_period public.wage_periods;
  v_count integer;
begin
  if v_entity is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  insert into public.wage_periods (entity_id, branch_id, period_month)
  values (v_entity, p_branch_id, v_month)
  on conflict (branch_id, period_month) do nothing;

  select * into v_period
  from public.wage_periods
  where branch_id = p_branch_id and period_month = v_month;

  if v_period.id is null then
    raise exception 'That branch is not available to you.' using errcode = '42501';
  end if;
  if v_period.status = 'locked' then
    raise exception 'This month is locked. Reopen it before recalculating.' using errcode = '22023';
  end if;

  with shifts_in as (
    select s.id, s.doctor_id, s.shift_date,
           extract(epoch from (s.ends_at - s.starts_at))::int / 60 as scheduled_minutes,
           coalesce((
             select r.hourly_rate from public.doctor_branch_rates r
             where r.doctor_id = s.doctor_id and r.branch_id = s.branch_id
               and r.effective_from <= s.shift_date
               and (r.effective_to is null or r.effective_to >= s.shift_date)
             limit 1
           ), 0) as rate
    from public.shifts s
    join public.doctors d on d.id = s.doctor_id and d.wage_calc_enabled
    where s.entity_id = v_entity
      and s.branch_id = p_branch_id
      and s.day_type = 'working'
      and s.shift_date >= v_month and s.shift_date < v_next
  ),
  per_doctor as (
    select si.doctor_id,
           coalesce(sum(a.regular_minutes), 0)::int as regular_minutes,
           coalesce(sum(a.ot_minutes), 0)::int as ot_minutes,
           round(coalesce(sum((coalesce(a.regular_minutes, 0) + coalesce(a.ot_minutes, 0)) * si.rate / 60.0), 0), 2) as professional_fee,
           round(sum(si.scheduled_minutes * si.rate / 60.0), 2) as probable_income,
           count(distinct si.shift_date) filter (
             where a.status in ('present', 'regularised') and coalesce(a.regular_minutes, 0) + coalesce(a.ot_minutes, 0) > 0
           )::int as days_worked,
           count(distinct si.shift_date)::int as workable_days,
           -- BUG-28: two OT shifts on one day are one OT day.
           count(distinct si.shift_date) filter (where coalesce(a.ot_minutes, 0) > 0)::int as ot_days,
           count(*) filter (where a.late_treatment = 'waived')::int as lates_waived,
           count(*) filter (where a.late_treatment = 'deducted')::int as lates_deducted,
           (array_agg(si.rate order by si.shift_date desc))[1] as latest_rate
    from shifts_in si
    left join public.attendance_records a on a.shift_id = si.id
    group by si.doctor_id
  )
  insert into public.fee_calculations as fc (
    entity_id, wage_period_id, doctor_id, branch_id,
    regular_minutes, ot_minutes, effective_minutes, hourly_rate,
    gross_professional_fee, tds_rate,
    days_worked, total_workable_days, ot_days, lates_waived, lates_deducted,
    probable_income
  )
  select v_entity, v_period.id, p.doctor_id, p_branch_id,
         p.regular_minutes, p.ot_minutes, p.regular_minutes + p.ot_minutes, p.latest_rate,
         p.professional_fee,
         case
           when d.tds_excluded then 0
           when d.category_code = 'on_call' and not e.apply_tds_to_oncall then 0
           else coalesce(d.tds_rate_override, e.default_tds_rate, 10)
         end,
         p.days_worked, p.workable_days, p.ot_days, p.lates_waived, p.lates_deducted,
         p.probable_income
  from per_doctor p
  join public.doctors d on d.id = p.doctor_id
  join public.entities e on e.id = d.entity_id
  on conflict (wage_period_id, doctor_id) do update set
    regular_minutes = excluded.regular_minutes,
    ot_minutes = excluded.ot_minutes,
    effective_minutes = excluded.effective_minutes,
    hourly_rate = excluded.hourly_rate,
    gross_professional_fee = excluded.gross_professional_fee,
    tds_rate = excluded.tds_rate,
    days_worked = excluded.days_worked,
    total_workable_days = excluded.total_workable_days,
    ot_days = excluded.ot_days,
    lates_waived = excluded.lates_waived,
    lates_deducted = excluded.lates_deducted,
    probable_income = excluded.probable_income;

  get diagnostics v_count = row_count;

  -- BUG-02: a doctor calculated earlier but with no qualifying shift now
  -- (all shifts reassigned/swapped away, or wage_calc_enabled switched off)
  -- used to keep the old minutes and fee. Zero them rather than delete the
  -- row: fee_line_items cascade on delete, and manual adjustments and
  -- incentives must survive. The zeroed row stays visible in payroll,
  -- labelled "No qualifying shifts this month", so the change is obvious
  -- to whoever recalculated rather than silently disappearing.
  --
  -- The "qualifying shift" test below must stay identical to the shifts_in
  -- filter above (the CTE is out of scope after the insert).
  update public.fee_calculations fc
  set regular_minutes = 0,
      ot_minutes = 0,
      effective_minutes = 0,
      gross_professional_fee = 0,
      days_worked = 0,
      total_workable_days = 0,
      ot_days = 0,
      lates_waived = 0,
      lates_deducted = 0,
      probable_income = 0
  where fc.wage_period_id = v_period.id
    and fc.branch_id = p_branch_id
    and not exists (
      select 1
      from public.shifts s
      join public.doctors d on d.id = s.doctor_id and d.wage_calc_enabled
      where s.entity_id = v_entity
        and s.branch_id = p_branch_id
        and s.day_type = 'working'
        and s.shift_date >= v_month and s.shift_date < v_next
        and s.doctor_id = fc.doctor_id
    );

  perform public.refresh_fee_totals(v_period.id);

  if p_lock then
    update public.wage_periods
    set status = 'locked', generated_at = now(), generated_by_user_id = app.current_user_id(),
        locked_at = now(), locked_by_user_id = app.current_user_id()
    where id = v_period.id;
  end if;

  return v_count;
end;
$$;
