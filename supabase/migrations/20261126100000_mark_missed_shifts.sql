-- B-06 (Demo audit, 24 Nov 2026): a shift that ended with no check-in was
-- never closed. Timesheets showed "—", the absence never reached the
-- attendance report, and check-in stayed open hours after the shift.
--
-- The app now treats an ended, unchecked shift as missed on sight and closes
-- check-in. This function makes it durable: the daily cron writes a 'missed'
-- attendance row for every such published working shift in the last 7 days,
-- so reports, the wage run and the regularisation flow all see the same
-- state. A missed row is unpaid until it is regularised, exactly as when HR
-- marks one missed by hand.
--
-- Rows in a locked wage month are skipped (guard_locked_attendance would
-- refuse them, and a locked month is final). service_role only.

create or replace function public.mark_missed_shifts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
  marked integer := 0;
begin
  for s in
    select sh.id, sh.entity_id, sh.doctor_id, sh.branch_id, sh.shift_date,
           (sh.starts_at at time zone e.timezone) as scheduled_in,
           (sh.ends_at at time zone e.timezone) as scheduled_out
    from public.shifts sh
    join public.entities e on e.id = sh.entity_id
    where sh.day_type = 'working'
      and sh.publish_status = 'published'
      and sh.branch_id is not null
      and sh.start_time is not null
      and sh.end_time is not null
      and sh.shift_date >= current_date - 7
      and (sh.ends_at at time zone e.timezone) < now()
      and not exists (
        select 1 from public.attendance_records a
        where a.shift_id = sh.id
          and (a.actual_in_at is not null or a.status <> 'scheduled')
      )
  loop
    begin
      insert into public.attendance_records
        (entity_id, doctor_id, shift_id, branch_id, work_date,
         scheduled_in_at, scheduled_out_at, checkin_mode_used, status)
      values
        (s.entity_id, s.doctor_id, s.id, s.branch_id, s.shift_date,
         s.scheduled_in, s.scheduled_out, 'counter', 'missed')
      on conflict (shift_id) do update
        set status = 'missed'
        where public.attendance_records.actual_in_at is null
          and public.attendance_records.status = 'scheduled';
      marked := marked + 1;
    exception when others then
      -- Locked wage month or a concurrent write: leave this one alone.
      null;
    end;
  end loop;
  return marked;
end;
$$;

comment on function public.mark_missed_shifts() is
  'Daily cron: marks published working shifts that ended in the last 7 days with no check-in as missed. Skips locked months. service_role only.';

revoke all on function public.mark_missed_shifts() from public, anon, authenticated;
grant execute on function public.mark_missed_shifts() to service_role;
