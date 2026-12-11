-- BUG-15 (audit 11 Dec 2026): auto-checkout could stall for every tenant.
--
-- run_auto_checkout took the 2,000 oldest open check-ins across ALL tenants
-- and only then skipped rows whose tenant has auto-checkout off (the
-- default), whose close time hadn't come yet, or whose pay month is locked.
-- Once 2,000 such rows piled up, rows from tenants that had it switched on
-- were never reached.
--
-- The filters now sit in the query, so the limit only counts rows that will
-- actually be closed. The partial index serves exactly that scan. Copied
-- from 20261126170000_rounding_rules_and_auto_checkout.sql (the only
-- definition; production matches apart from comments, checked 11 Dec 2026).

create index if not exists attendance_records_open_checkins_idx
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
  closed integer := 0;
begin
  for r in
    select c.id, c.scheduled_in_at, c.scheduled_out_at, c.effective_in_at, c.due
    from (
      select a.id, a.scheduled_in_at, a.scheduled_out_at, a.effective_in_at,
             case
               when cfg.v ->> 'mode' = 'fixed_time' then
                 -- The first time the clock shows `at` on or after the scheduled end.
                 case
                   when ((a.scheduled_out_at at time zone e.timezone)::date + (cfg.v ->> 'at')::time) at time zone e.timezone
                        >= a.scheduled_out_at
                   then ((a.scheduled_out_at at time zone e.timezone)::date + (cfg.v ->> 'at')::time) at time zone e.timezone
                   else (((a.scheduled_out_at at time zone e.timezone)::date + 1) + (cfg.v ->> 'at')::time) at time zone e.timezone
                 end
               else a.scheduled_out_at + make_interval(mins => (cfg.v ->> 'after_minutes')::int)
             end as due
      from public.attendance_records a
      join public.entities e on e.id = a.entity_id
      join public.branches b on b.id = a.branch_id
      cross join lateral (select coalesce(b.auto_checkout, e.auto_checkout) as v) cfg
      where a.actual_in_at is not null
        and a.actual_out_at is null
        and a.scheduled_out_at < now()
        -- BUG-15: only tenants/branches with auto-checkout on ...
        and coalesce((cfg.v ->> 'enabled')::boolean, false)
        -- ... and only months that aren't locked.
        and not exists (
          select 1 from public.wage_periods wp
          where wp.branch_id = a.branch_id
            and wp.period_month = date_trunc('month', a.work_date)::date
            and wp.status = 'locked'
        )
    ) c
    -- ... and only rows whose close time has come.
    where c.due <= now()
    order by c.scheduled_out_at
    limit 2000
  loop
    begin
      update public.attendance_records
      set actual_out_at = r.due,
          effective_out_at = greatest(r.scheduled_out_at, coalesce(r.effective_in_at, r.scheduled_in_at)),
          regular_minutes = greatest(0, round(extract(epoch from (r.scheduled_out_at - coalesce(r.effective_in_at, r.scheduled_in_at))) / 60))::int,
          ot_minutes = 0,
          auto_checked_out = true
      where id = r.id
        and actual_out_at is null;
      closed := closed + 1;
    exception when others then
      -- A locked pay month the filter above missed (guard_locked_attendance
      -- also checks the doctor's home branch) or similar: skip the row.
      null;
    end;
  end loop;
  return closed;
end;
$$;
