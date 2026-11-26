-- Ibrahim, 26 Nov 2026 (Demo audit B-04, B-19):
--
-- 1. Rounding rules become tenant settings instead of constants in
--    src/lib/timesheets/engine.ts. One rule set has three parts, each "free
--    up to G minutes, then rounded up in steps of S":
--      late arrival   (cut from pay)        default G 20, S 30
--      early leaving  (cut from pay)        default G 20, S 30
--      overtime       (paid)                default G 19, S 30
--    The defaults reproduce the old hard-coded bands exactly
--    (0–20 → 0, 21–50 → 30, 51–80 → 60 …; OT 0–19 → 0, 20–49 → 30 …), so no
--    stored attendance changes meaning.
--
--    Precedence: permanent doctor's own rules → branch rules → organisation.
--    On-call doctors never carry their own rules (the trigger below clears
--    them if a doctor moves to on-call).
--
-- 2. Auto checkout. A shift still checked in is closed by a pg_cron job,
--    either at a fixed clock time (the first one at or after the scheduled
--    end) or a set number of minutes after the scheduled end. Organisation
--    setting with an optional branch override.
--
--    Pay on an auto checkout stops at the scheduled end: no overtime is
--    credited for time nobody recorded. The doctor can still claim it through
--    a regularisation correction, which recomputes the record normally.
--
-- branches.round_off_step_minutes and round_off_bands stay as they are; both
-- were never read by the engine. The branch form stops showing the step.

-- Validation --------------------------------------------------------------

-- Missing keys, wrong types and out-of-range numbers all fail (never null,
-- which a check constraint would let through).
create or replace function app.valid_rounding_rules(r jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select r is null or coalesce(
    jsonb_typeof(r) = 'object'
    and (select bool_and(
          case
            when jsonb_typeof(r -> k) is distinct from 'number' then false
            when (r ->> k)::numeric <> floor((r ->> k)::numeric) then false
            when k like '%_step' then (r ->> k)::numeric between 1 and 240
            else (r ->> k)::numeric between 0 and 240
          end)
         from unnest(array['late_grace','late_step','early_out_grace','early_out_step','ot_grace','ot_step']) k),
    false);
$$;

create or replace function app.valid_auto_checkout(c jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select c is null or coalesce(
    jsonb_typeof(c) = 'object'
    and jsonb_typeof(c -> 'enabled') = 'boolean'
    and c ->> 'mode' in ('fixed_time', 'after_end')
    and coalesce(c ->> 'at', '') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    and case
          when jsonb_typeof(c -> 'after_minutes') is distinct from 'number' then false
          else (c ->> 'after_minutes')::numeric between 0 and 1440
               and (c ->> 'after_minutes')::numeric = floor((c ->> 'after_minutes')::numeric)
        end,
    false);
$$;

-- Columns -----------------------------------------------------------------

alter table public.entities
  add column rounding_rules jsonb not null
    default '{"late_grace":20,"late_step":30,"early_out_grace":20,"early_out_step":30,"ot_grace":19,"ot_step":30}'::jsonb
    constraint entities_rounding_rules_valid check (app.valid_rounding_rules(rounding_rules)),
  add column auto_checkout jsonb not null
    default '{"enabled":false,"mode":"after_end","at":"23:00","after_minutes":120}'::jsonb
    constraint entities_auto_checkout_valid check (app.valid_auto_checkout(auto_checkout));

comment on column public.entities.rounding_rules is
  'Organisation rounding rules: late_grace/late_step, early_out_grace/early_out_step, ot_grace/ot_step (minutes). Free up to *_grace, then rounded up in *_step steps.';
comment on column public.entities.auto_checkout is
  'Auto checkout: {enabled, mode: fixed_time|after_end, at: "HH:MM", after_minutes}. Run by public.run_auto_checkout().';

alter table public.branches
  add column rounding_rules jsonb
    constraint branches_rounding_rules_valid check (app.valid_rounding_rules(rounding_rules)),
  add column auto_checkout jsonb
    constraint branches_auto_checkout_valid check (app.valid_auto_checkout(auto_checkout));

comment on column public.branches.rounding_rules is 'Branch override of entities.rounding_rules; null follows the organisation.';
comment on column public.branches.auto_checkout is 'Branch override of entities.auto_checkout; null follows the organisation.';

alter table public.doctors
  add column rounding_rules jsonb
    constraint doctors_rounding_rules_valid check (app.valid_rounding_rules(rounding_rules));

comment on column public.doctors.rounding_rules is
  'Permanent doctors only: overrides branch and organisation rounding rules. Null follows the branch.';

alter table public.attendance_records
  add column auto_checked_out boolean not null default false;

comment on column public.attendance_records.auto_checked_out is
  'Closed by run_auto_checkout(): pay stops at the scheduled end until a regularisation corrects it.';

-- On-call doctors cannot hold their own rules.
create or replace function app.clear_on_call_rounding()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.category_code <> 'permanent' then
    new.rounding_rules := null;
  end if;
  return new;
end;
$$;

create trigger clear_on_call_rounding
  before insert or update of category_code, rounding_rules on public.doctors
  for each row execute function app.clear_on_call_rounding();

-- Auto checkout job --------------------------------------------------------

-- Open check-ins whose scheduled end has passed: the only rows the job reads.
create index attendance_records_open_past_end_idx
  on public.attendance_records (scheduled_out_at)
  where actual_in_at is not null and actual_out_at is null;

create or replace function public.run_auto_checkout()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  due timestamptz;
  local_end date;
  closed integer := 0;
begin
  for r in
    select a.id, a.scheduled_in_at, a.scheduled_out_at, a.effective_in_at,
           coalesce(b.auto_checkout, e.auto_checkout) as cfg,
           e.timezone as tz
    from public.attendance_records a
    join public.entities e on e.id = a.entity_id
    join public.branches b on b.id = a.branch_id
    where a.actual_in_at is not null
      and a.actual_out_at is null
      and a.scheduled_out_at < now()
    order by a.scheduled_out_at
    limit 2000
  loop
    continue when not coalesce((r.cfg ->> 'enabled')::boolean, false);

    if r.cfg ->> 'mode' = 'fixed_time' then
      -- The first time the clock shows `at` on or after the scheduled end.
      local_end := (r.scheduled_out_at at time zone r.tz)::date;
      due := (local_end + (r.cfg ->> 'at')::time) at time zone r.tz;
      if due < r.scheduled_out_at then
        due := ((local_end + 1) + (r.cfg ->> 'at')::time) at time zone r.tz;
      end if;
    else
      due := r.scheduled_out_at + make_interval(mins => (r.cfg ->> 'after_minutes')::int);
    end if;

    continue when due > now();

    begin
      update public.attendance_records
      set actual_out_at = due,
          effective_out_at = greatest(r.scheduled_out_at, coalesce(r.effective_in_at, r.scheduled_in_at)),
          regular_minutes = greatest(0, round(extract(epoch from (r.scheduled_out_at - coalesce(r.effective_in_at, r.scheduled_in_at))) / 60))::int,
          ot_minutes = 0,
          auto_checked_out = true
      where id = r.id
        and actual_out_at is null;
      closed := closed + 1;
    exception when others then
      -- A locked pay month (guard_locked_attendance) or similar: skip the row.
      null;
    end;
  end loop;
  return closed;
end;
$$;

comment on function public.run_auto_checkout() is
  'Closes open check-ins per the organisation/branch auto checkout setting. Runs every 5 minutes from pg_cron.';

revoke all on function public.run_auto_checkout() from public, anon, authenticated;
grant execute on function public.run_auto_checkout() to service_role;

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('auto-checkout', '*/5 * * * *', 'select public.run_auto_checkout()');
