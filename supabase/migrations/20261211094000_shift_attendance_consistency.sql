-- BUG-05 (audit 11 Dec 2026): editing or deleting a shift that already has
-- a check-in silently corrupted pay.
--
-- app.stamp_attendance_from_shift copies doctor/branch/date onto attendance
-- only when the ATTENDANCE row's shift_id is written, never when the SHIFT
-- changes. So, once a doctor had checked in:
--   * moving the shift to another branch left attendance on the old branch
--     (wrong RLS scope and branch reports);
--   * switching the day to off/weekly-off dropped the worked hours from pay
--     (the wage run only counts day_type = 'working');
--   * reassigning it to another doctor paid the wrong person;
--   * deleting a DRAFT shift cascaded away its attendance (the app only
--     checked published shifts, but self check-in doesn't need publishing).
--
-- The server actions now refuse these and recompute minutes when only the
-- times change. This trigger is the backstop for every other path — swaps,
-- offers, leave, the REST API. The service role (auth.uid() null) and
-- platform admins keep the ability to repair data.

create or replace function app.guard_shift_with_attendance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (select app.is_platform_admin()) then
    return coalesce(new, old);
  end if;

  if not exists (
    select 1 from public.attendance_records a
    where a.shift_id = old.id and a.actual_in_at is not null
  ) then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    raise exception 'This shift has a recorded check-in. Correct or remove the attendance first.'
      using errcode = '23503';
  end if;

  if new.day_type is distinct from old.day_type
     or new.doctor_id is distinct from old.doctor_id
     or new.branch_id is distinct from old.branch_id
     or new.shift_date is distinct from old.shift_date then
    raise exception 'This shift has a recorded check-in, so its doctor, branch, date or day type cannot change. Correct or remove the attendance first.'
      using errcode = '23503';
  end if;

  return new;
end;
$$;

comment on function app.guard_shift_with_attendance() is
  'BUG-05: a shift with a recorded check-in cannot be deleted or change doctor, branch, date or day type, except by the service role.';

revoke all on function app.guard_shift_with_attendance() from public, anon, authenticated;

create trigger shift_attendance_guard
  before update or delete on public.shifts
  for each row execute function app.guard_shift_with_attendance();
