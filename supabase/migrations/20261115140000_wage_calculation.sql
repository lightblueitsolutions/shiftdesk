-- Monthly wage and fee calculation (spec section 9).
--
-- calculate_wage_period recomputes every doctor's fee for one branch-month
-- from effective attendance, and optionally locks the month. It runs as the
-- caller (SECURITY INVOKER), so RLS decides what it may read and write, and
-- it is one all-or-nothing statement per run.
--
-- Pay is effective minutes × the hourly rate in force at that branch on the
-- day worked, so a mid-month rate change is honoured shift by shift.
-- Bonus, ad hoc deduction and free-text fee heads entered by HR survive a
-- recalculation; only the computed columns are rewritten.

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
           count(*) filter (where coalesce(a.ot_minutes, 0) > 0)::int as ot_days,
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
         coalesce(d.tds_rate_override, e.default_tds_rate, 10),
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

-- Totals derived from the computed fee plus HR's adjustments. Called after a
-- recalculation and after any bonus, deduction or fee-head change.
--   gross   = professional fee + earning heads + bonus
--   TDS     = gross × rate (flat, from month one: spec's known V1 gap)
--   current = gross − ad hoc deduction − deduction heads
--   credited = current − TDS
create or replace function public.refresh_fee_totals(p_wage_period_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.fee_calculations fc
  set other_heads_total = t.earnings,
      gross_total = fc.gross_professional_fee + t.earnings + fc.bonus_amount,
      tds_amount = round((fc.gross_professional_fee + t.earnings + fc.bonus_amount) * fc.tds_rate / 100, 2),
      current_income = fc.gross_professional_fee + t.earnings + fc.bonus_amount - fc.adhoc_deduction - t.deductions,
      amount_credited = fc.gross_professional_fee + t.earnings + fc.bonus_amount - fc.adhoc_deduction - t.deductions
                        - round((fc.gross_professional_fee + t.earnings + fc.bonus_amount) * fc.tds_rate / 100, 2)
  from (
    select c.id,
           coalesce(sum(li.amount) filter (where li.kind = 'earning'), 0) as earnings,
           coalesce(sum(li.amount) filter (where li.kind = 'deduction'), 0) as deductions
    from public.fee_calculations c
    left join public.fee_line_items li on li.fee_calculation_id = c.id
    where c.wage_period_id = p_wage_period_id
    group by c.id
  ) t
  where fc.id = t.id;
$$;

-- A locked month's figures are final: nothing may change them until an
-- Approver reopens the month.
create or replace function app.guard_locked_fee_calculation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := coalesce(new.wage_period_id, old.wage_period_id);
begin
  if exists (select 1 from public.wage_periods wp where wp.id = target and wp.status = 'locked') then
    raise exception 'This pay period is locked: its fees can no longer be edited (spec section 9)'
      using errcode = 'raise_exception';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger guard_locked_fee_calculation
before insert or update or delete on public.fee_calculations
for each row execute function app.guard_locked_fee_calculation();

-- Reopening a locked month needs an Approver (spec section 9); locking only
-- needs wage.manage, which RLS already checks.
create or replace function app.guard_wage_period_reopen()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'locked' and new.status = 'open'
     and auth.uid() is not null
     and not app.is_platform_admin()
     and not exists (
       select 1 from public.users u
       where u.auth_user_id = auth.uid() and u.is_active and (u.is_approver or u.is_entity_admin)
     ) then
    raise exception 'Only an Approver can reopen a locked month.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_wage_period_reopen
before update on public.wage_periods
for each row execute function app.guard_wage_period_reopen();

revoke all on function public.calculate_wage_period(uuid, date, boolean) from public, anon;
revoke all on function public.refresh_fee_totals(uuid) from public, anon;
grant execute on function public.calculate_wage_period(uuid, date, boolean) to authenticated;
grant execute on function public.refresh_fee_totals(uuid) to authenticated;
