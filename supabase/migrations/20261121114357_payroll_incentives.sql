-- Payroll incentives: a named, per-entity list of incentive types (for
-- example "Home Visit Fee") that payroll staff pick from when finalising a
-- month, one amount per type per doctor.
--
-- This deliberately narrows spec §9's "everything else stays free text". The
-- free-text heads stay exactly as they were. Incentives sit beside them for
-- one reason: a free-text label cannot be matched month to month, so it can
-- only ever have a lumped YTD. A catalogue row can, and the payslip has to
-- show a year-to-date figure per incentive type.
--
-- Three decisions shape this migration:
--
-- 1. Incentive lines are ordinary fee_line_items rows with an
--    incentive_type_id. They inherit the month lock trigger, the audit
--    trigger and the doctor-reads-own RLS that the fee heads already have,
--    instead of re-implementing all three on a parallel table.
--
-- 2. One line per incentive type per doctor per month, enforced by a unique
--    index. A second "Home Visit Fee" on the same slip would make the YTD
--    ambiguous and the slip confusing; the UI updates the amount instead.
--    Zero is a valid amount (the existing check already allows it), so a
--    type can be shown on the slip with nothing paid this month.
--
-- 3. fee_calculations gets its own incentives_total, and other_heads_total
--    now means the free-text earning heads only. Gross, and so TDS, still
--    includes both: incentives are taxed exactly like any other earning.
--    Existing locked rows are unaffected because no incentive line can exist
--    before this migration, so their other_heads_total already means the
--    free-text heads and their incentives_total is correctly 0.

-- ---------------------------------------------------------------------------
-- The catalogue
-- ---------------------------------------------------------------------------

create table incentive_types (
  id                 uuid primary key default gen_random_uuid(),
  entity_id          uuid not null references entities (id) on delete cascade,

  name               text not null,
  -- Archived types stay so past payslips and YTD keep their history; they
  -- just stop appearing in the payroll picklist.
  is_active          boolean not null default true,

  created_by_user_id uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint incentive_types_id_entity_unique unique (entity_id, id),
  constraint incentive_types_name_length check (char_length(btrim(name)) between 2 and 60),

  constraint incentive_types_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null
);

comment on table incentive_types is
  'Named incentive types an entity pays on top of the shift fee (e.g. Home Visit Fee). Picked from at payroll time; YTD is tracked per type.';

create trigger set_updated_at before update on incentive_types
  for each row execute function extensions.moddatetime (updated_at);

create trigger audit_row after insert or update or delete on incentive_types
  for each row execute function app.audit_row();

-- Names are unique per entity, ignoring case and surrounding spaces.
create unique index incentive_types_entity_name_unique
  on incentive_types (entity_id, lower(btrim(name)));
-- The picklist and the settings list: active first, by name.
create index incentive_types_entity_active_idx
  on incentive_types (entity_id, is_active, name);
create index incentive_types_created_by_fk_idx
  on incentive_types (entity_id, created_by_user_id);


-- ---------------------------------------------------------------------------
-- Incentive lines on the fee calculation
-- ---------------------------------------------------------------------------

alter table fee_line_items
  add column incentive_type_id uuid;

alter table fee_line_items
  add constraint fee_line_items_incentive_type_fkey
    foreign key (entity_id, incentive_type_id)
    references incentive_types (entity_id, id) on delete restrict,
  -- An incentive is always money paid to the doctor.
  add constraint fee_line_items_incentive_is_earning
    check (incentive_type_id is null or kind = 'earning');

comment on column fee_line_items.incentive_type_id is
  'Set for incentive lines picked from incentive_types; null for spec §9 free-text heads. label holds the type''s name as it was when entered.';

create unique index fee_line_items_one_per_incentive_type
  on fee_line_items (fee_calculation_id, incentive_type_id)
  where incentive_type_id is not null;
-- Covers the composite FK and the per-type YTD lookup.
create index fee_line_items_incentive_type_fk_idx
  on fee_line_items (entity_id, incentive_type_id)
  where incentive_type_id is not null;

alter table fee_calculations
  add column incentives_total numeric(12, 2) not null default 0;

comment on column fee_calculations.incentives_total is
  'Sum of the incentive lines (fee_line_items with an incentive_type_id). Part of gross, so TDS applies to it.';
comment on column fee_calculations.other_heads_total is
  'Sum of the free-text earning heads in fee_line_items, excluding incentive lines. YTD reports these as a single lump (spec §9).';


-- ---------------------------------------------------------------------------
-- Totals: incentives join gross before TDS
-- ---------------------------------------------------------------------------
--   gross    = professional fee + free-text earnings + incentives + bonus
--   TDS      = gross × rate
--   current  = gross − ad hoc deduction − deduction heads
--   credited = current − TDS

create or replace function public.refresh_fee_totals(p_wage_period_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.fee_calculations fc
  set other_heads_total = t.earnings,
      incentives_total = t.incentives,
      gross_total = fc.gross_professional_fee + t.earnings + t.incentives + fc.bonus_amount,
      tds_amount = round((fc.gross_professional_fee + t.earnings + t.incentives + fc.bonus_amount) * fc.tds_rate / 100, 2),
      current_income = fc.gross_professional_fee + t.earnings + t.incentives + fc.bonus_amount - fc.adhoc_deduction - t.deductions,
      amount_credited = fc.gross_professional_fee + t.earnings + t.incentives + fc.bonus_amount - fc.adhoc_deduction - t.deductions
                        - round((fc.gross_professional_fee + t.earnings + t.incentives + fc.bonus_amount) * fc.tds_rate / 100, 2)
  from (
    select c.id,
           coalesce(sum(li.amount) filter (where li.kind = 'earning' and li.incentive_type_id is null), 0) as earnings,
           coalesce(sum(li.amount) filter (where li.incentive_type_id is not null), 0) as incentives,
           coalesce(sum(li.amount) filter (where li.kind = 'deduction'), 0) as deductions
    from public.fee_calculations c
    left join public.fee_line_items li on li.fee_calculation_id = c.id
    where c.wage_period_id = p_wage_period_id
    group by c.id
  ) t
  where fc.id = t.id;
$$;


-- ---------------------------------------------------------------------------
-- YTD view: incentives as their own column
-- ---------------------------------------------------------------------------
-- Appended as the last column so create or replace keeps working.

create or replace view doctor_ytd_fees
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
  count(*)                          as months_counted,
  sum(fc.incentives_total)          as ytd_incentives
from fee_calculations fc
join wage_periods wp on wp.id = fc.wage_period_id
where wp.status = 'locked'
group by fc.entity_id, fc.doctor_id, 3;


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
-- Everyone in the entity may read the names (a doctor's payslip shows them).
-- Only the wage master permission may change them, the same permission that
-- edits doctor rates.

alter table incentive_types enable row level security;

create policy incentive_types_select on incentive_types
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or entity_id = (select app.current_entity_id())
  );

create policy incentive_types_write on incentive_types
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.wage.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.wage.manage')))
  );

revoke all on incentive_types from anon;
