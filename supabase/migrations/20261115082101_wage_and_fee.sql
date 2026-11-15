-- ShiftDesk — Wage and Fee Calculation
--
-- Spec §9. Pay is hourly rate × effective hours, under Section 194J only: V1
-- has no salaried doctors, no Section 192, no PF or ESI. The rate comes from
-- the (doctor, branch) pair for the branch each shift belongs to.
--
-- Three things are deliberate here:
--
-- 1. Minutes, not hours. Effective times are timestamps and the round-off
--    bands work in minutes, so storing minutes keeps the arithmetic exact and
--    leaves the hours presentation to the UI.
--
-- 2. The rate is snapshotted onto each calculation. doctor_branch_rates keeps
--    dated history, but a locked month must stay reproducible even if that
--    history is later corrected.
--
-- 3. The month lock is enforced by triggers, not only in application code.
--    Spec §9 says generating the report freezes the month: attendance and
--    free-text fee heads for it can no longer be edited. That is a statement
--    about money that has already been reported, so it belongs in the database
--    where no code path can skip it.

-- ---------------------------------------------------------------------------
-- Pay periods
-- ---------------------------------------------------------------------------

create table wage_periods (
  id                   uuid primary key default gen_random_uuid(),
  entity_id            uuid not null,
  branch_id            uuid not null,

  -- Always the first day of the month. Spec §9: the pay period is monthly.
  period_month         date not null,

  status               wage_period_status not null default 'open',

  generated_at         timestamptz,
  generated_by_user_id uuid,
  locked_at            timestamptz,
  locked_by_user_id    uuid,

  -- Spec §9: reopening a locked month requires explicit Approver action and
  -- invalidates downstream YTD until the report is regenerated.
  reopened_at          timestamptz,
  reopened_by_user_id  uuid,

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint wage_periods_id_entity_unique unique (entity_id, id),
  constraint wage_periods_one_per_branch_month unique (branch_id, period_month),
  constraint wage_periods_month_is_first_of_month
    check (period_month = date_trunc('month', period_month)::date),
  constraint wage_periods_locked_at_present
    check ((status = 'locked') = (locked_at is not null)),

  constraint wage_periods_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete cascade,
  constraint wage_periods_generated_by_fkey
    foreign key (entity_id, generated_by_user_id) references users (entity_id, id) on delete set null,
  constraint wage_periods_locked_by_fkey
    foreign key (entity_id, locked_by_user_id) references users (entity_id, id) on delete set null,
  constraint wage_periods_reopened_by_fkey
    foreign key (entity_id, reopened_by_user_id) references users (entity_id, id) on delete set null
);

comment on table wage_periods is
  'One monthly pay period per branch (spec §9). Locking it freezes that month''s attendance and free-text fee heads.';

create trigger set_updated_at before update on wage_periods
  for each row execute function extensions.moddatetime (updated_at);

create index wage_periods_entity_id_idx on wage_periods (entity_id);
create index wage_periods_branch_month_idx on wage_periods (branch_id, period_month desc);


-- ---------------------------------------------------------------------------
-- Per-doctor fee calculation
-- ---------------------------------------------------------------------------
-- Doctors with wage_calc_enabled = false (spec §3 v1.4) get no row here at
-- all: no TDS, no fee report line, no YTD entry.

create table fee_calculations (
  id                      uuid primary key default gen_random_uuid(),
  entity_id               uuid not null,
  wage_period_id          uuid not null,
  doctor_id               uuid not null,
  branch_id               uuid not null,

  -- Spec §9 (v1.5): Regular and OT are reported as separate lines, so they are
  -- stored split rather than reconstructed at report time.
  regular_minutes         integer not null default 0,
  ot_minutes              integer not null default 0,
  effective_minutes       integer not null default 0,

  -- Snapshot of the rate actually applied, so a locked month stays
  -- reproducible if doctor_branch_rates is corrected afterwards.
  hourly_rate             numeric(10, 2) not null,

  gross_professional_fee  numeric(12, 2) not null default 0,

  -- Spec §9: free-text heads, kept as a total here and itemised in
  -- fee_line_items. The total is what YTD reports as one "Other Heads" lump.
  other_heads_total       numeric(12, 2) not null default 0,
  bonus_amount            numeric(12, 2) not null default 0,
  adhoc_deduction         numeric(12, 2) not null default 0,

  gross_total             numeric(12, 2) not null default 0,

  -- Spec §9: 10% under 194J by default, from the Entity, overridable per
  -- doctor. Snapshotted for the same reason as the hourly rate.
  tds_rate                numeric(5, 2) not null,
  tds_amount              numeric(12, 2) not null default 0,
  amount_credited         numeric(12, 2) not null default 0,

  -- Spec §9, PDF content.
  days_worked             integer not null default 0,
  total_workable_days     integer not null default 0,
  ot_days                 integer not null default 0,
  lates_waived            integer not null default 0,
  lates_deducted          integer not null default 0,
  -- What the doctor would have earned at full attendance, against what they
  -- actually earned after every adjustment.
  probable_income         numeric(12, 2) not null default 0,
  current_income          numeric(12, 2) not null default 0,

  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint fee_calculations_id_entity_unique unique (entity_id, id),
  constraint fee_calculations_one_per_doctor_period unique (wage_period_id, doctor_id),

  constraint fee_calculations_minutes_non_negative
    check (regular_minutes >= 0 and ot_minutes >= 0 and effective_minutes >= 0),
  constraint fee_calculations_rate_non_negative check (hourly_rate >= 0),
  constraint fee_calculations_tds_rate_range
    check (tds_rate >= 0 and tds_rate <= 100),
  constraint fee_calculations_day_counts_non_negative
    check (days_worked >= 0 and total_workable_days >= 0 and ot_days >= 0),
  constraint fee_calculations_late_counts_non_negative
    check (lates_waived >= 0 and lates_deducted >= 0),

  constraint fee_calculations_period_fkey
    foreign key (entity_id, wage_period_id) references wage_periods (entity_id, id) on delete cascade,
  constraint fee_calculations_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint fee_calculations_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete restrict
);

comment on table fee_calculations is
  'One doctor''s fee for one pay period (spec §9). Doctors with wage/fee calculation disabled get no row at all.';
comment on column fee_calculations.hourly_rate is
  'Snapshot of the rate applied. doctor_branch_rates holds the dated history; this keeps a locked month reproducible.';
comment on column fee_calculations.other_heads_total is
  'Sum of the free-text fee heads in fee_line_items. YTD reports these as a single lump, since free-text labels cannot be matched reliably month to month (spec §9).';

create trigger set_updated_at before update on fee_calculations
  for each row execute function extensions.moddatetime (updated_at);

create index fee_calculations_entity_id_idx on fee_calculations (entity_id);
create index fee_calculations_period_idx on fee_calculations (wage_period_id);
create index fee_calculations_doctor_idx on fee_calculations (doctor_id);


-- ---------------------------------------------------------------------------
-- Free-text fee heads (spec §9)
-- ---------------------------------------------------------------------------
-- "Automated Professional Fees is the only non-free-text earning line —
-- everything else stays free text." Labels are therefore deliberately not
-- constrained to a catalogue.

create table fee_line_items (
  id                 uuid primary key default gen_random_uuid(),
  entity_id          uuid not null,
  fee_calculation_id uuid not null,

  label              text not null,
  amount             numeric(12, 2) not null,
  kind               fee_line_kind not null default 'earning',

  created_by_user_id uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint fee_line_items_amount_non_negative check (amount >= 0),

  constraint fee_line_items_calculation_fkey
    foreign key (entity_id, fee_calculation_id)
    references fee_calculations (entity_id, id) on delete cascade,
  constraint fee_line_items_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null
);

comment on table fee_line_items is
  'Labelled free-text fee heads such as "Home Visit Fee" (spec §9). Labels are intentionally unconstrained.';

create trigger set_updated_at before update on fee_line_items
  for each row execute function extensions.moddatetime (updated_at);

create index fee_line_items_entity_id_idx on fee_line_items (entity_id);
create index fee_line_items_calculation_idx on fee_line_items (fee_calculation_id);


-- ---------------------------------------------------------------------------
-- Month lock enforcement (spec §9)
-- ---------------------------------------------------------------------------

-- Derives the branch and month from the referenced shift rather than from the
-- row's own denormalised columns. BEFORE triggers on one table fire in name
-- order, so this guard runs before stamp_attendance_from_shift has filled
-- those columns in; reading the shift makes it independent of that order.
create or replace function app.guard_locked_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_shift_id uuid;
  locked_month    date;
begin
  if tg_op = 'DELETE' then
    target_shift_id := old.shift_id;
  else
    target_shift_id := new.shift_id;
  end if;

  select date_trunc('month', s.shift_date)::date
  into locked_month
  from public.shifts s
  join public.doctors d on d.id = s.doctor_id
  join public.wage_periods wp
    on wp.branch_id = coalesce(s.branch_id, d.home_branch_id)
   and wp.period_month = date_trunc('month', s.shift_date)::date
  where s.id = target_shift_id
    and wp.status = 'locked';

  if locked_month is not null then
    raise exception
      'Attendance for % at this branch is locked: the monthly fee report has been generated (spec section 9)',
      to_char(locked_month, 'Mon YYYY')
      using errcode = 'raise_exception';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

comment on function app.guard_locked_attendance() is
  'Spec §9. Blocks any change to attendance in a month whose fee report has been generated. Reopening the period lifts the block.';

create trigger guard_locked_attendance
  before insert or update or delete on attendance_records
  for each row execute function app.guard_locked_attendance();


create or replace function app.guard_locked_fee_line_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_calculation_id uuid;
begin
  if tg_op = 'DELETE' then
    target_calculation_id := old.fee_calculation_id;
  else
    target_calculation_id := new.fee_calculation_id;
  end if;

  if exists (
    select 1
    from public.fee_calculations fc
    join public.wage_periods wp on wp.id = fc.wage_period_id
    where fc.id = target_calculation_id
      and wp.status = 'locked'
  ) then
    raise exception
      'This pay period is locked: free-text fee heads can no longer be edited (spec section 9)'
      using errcode = 'raise_exception';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

comment on function app.guard_locked_fee_line_item() is
  'Spec §9. Blocks edits to free-text fee heads once the period containing them is locked.';

create trigger guard_locked_fee_line_item
  before insert or update or delete on fee_line_items
  for each row execute function app.guard_locked_fee_line_item();


-- ---------------------------------------------------------------------------
-- Year-to-date (spec §9)
-- ---------------------------------------------------------------------------
-- A view rather than a table, so YTD cannot drift from the months it sums.
-- Resets on the Indian financial year (April–March) to match 194J convention,
-- and counts only locked months.
--
-- security_invoker = on is essential: without it the view would run with its
-- owner's rights and hand every tenant everyone else's pay.

create view doctor_ytd_fees
with (security_invoker = on) as
select
  fc.entity_id,
  fc.doctor_id,
  case
    when extract(month from wp.period_month) >= 4
      then extract(year from wp.period_month)
    else extract(year from wp.period_month) - 1
  end::integer                      as financial_year_start,
  sum(fc.gross_professional_fee)    as ytd_professional_fees,
  sum(fc.tds_amount)                as ytd_tds,
  sum(fc.amount_credited)           as ytd_net,
  sum(fc.other_heads_total)         as ytd_other_heads,
  count(*)                          as months_counted
from fee_calculations fc
join wage_periods wp on wp.id = fc.wage_period_id
where wp.status = 'locked'
group by fc.entity_id, fc.doctor_id, 3;

comment on view doctor_ytd_fees is
  'Year-to-date fees per doctor on the Indian financial year (spec §9). Sums locked months only; free-text heads collapse into one lump.';

grant select on doctor_ytd_fees to authenticated;


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table wage_periods     enable row level security;
alter table fee_calculations enable row level security;
alter table fee_line_items   enable row level security;

create policy wage_periods_select on wage_periods
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or ((select app.has_permission('wage.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );

create policy wage_periods_write on wage_periods
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('wage.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('wage.manage')))
  );

-- Spec §10: a doctor downloads their own monthly fee statements.
create policy fee_calculations_select on fee_calculations
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('wage.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );

create policy fee_calculations_write on fee_calculations
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('wage.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('wage.manage')))
  );

create policy fee_line_items_select on fee_line_items
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or (select app.has_permission('wage.view'))
        or exists (
          select 1 from fee_calculations fc
          where fc.id = fee_line_items.fee_calculation_id
            and fc.doctor_id = (select app.current_doctor_id())
        )
      )
    )
  );

create policy fee_line_items_write on fee_line_items
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('wage.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('wage.manage')))
  );
