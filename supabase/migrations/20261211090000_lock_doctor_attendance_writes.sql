-- BUG-01 (audit 11 Dec 2026): doctors could rewrite their own attendance.
--
-- 20261210080000_backdated_attendance_entry.sql let a doctor INSERT a
-- checkin_mode_used = 'self' row and UPDATE any row of their own, with a
-- WITH CHECK that only looked at entity_id. A doctor's JWT plus the public key
-- was enough to PATCH regular_minutes / ot_minutes / late_treatment straight
-- into payroll, or to re-point a row at another shift.
--
-- Doctors need no RLS write access at all: their own check-in and check-out
-- run on the server through record(..., { mode: "self" }), which uses the
-- service role after the server action has checked the shift is theirs
-- (src/lib/timesheets/record.ts). So the doctor branch is removed from both
-- policies, and the update policy's WITH CHECK now repeats the permission
-- test instead of only pinning the entity.
--
-- ALTER POLICY rather than drop + create: same result, and it is not treated
-- as a destructive statement by the migration tooling.

alter policy attendance_records_insert on public.attendance_records
  with check (
    entity_id = (select app.current_entity_id())
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  );

alter policy attendance_records_update on public.attendance_records
  using (
    entity_id = (select app.current_entity_id())
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  )
  with check (
    entity_id = (select app.current_entity_id())
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  );

-- An attendance row belongs to one shift for life. Even a timesheet clerk
-- must not move worked minutes onto another shift, doctor or organisation.
--
-- doctor_id / branch_id / work_date are copies of the shift's values (see
-- app.stamp_attendance_from_shift). An upsert legitimately re-sends them, so
-- they are only refused when they would stop matching the shift — which also
-- covers an UPDATE that leaves shift_id out of its SET list and so never
-- fires the stamp trigger.
--
-- auth.uid() is null for the service role and pg_cron (auto checkout, admin
-- repair scripts), which keep full control.
create or replace function app.guard_attendance_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shift public.shifts;
  v_branch uuid;
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.shift_id is distinct from old.shift_id
     or new.entity_id is distinct from old.entity_id then
    raise exception 'Attendance cannot be moved to another shift or organisation.'
      using errcode = '42501';
  end if;

  if new.doctor_id is distinct from old.doctor_id
     or new.branch_id is distinct from old.branch_id
     or new.work_date is distinct from old.work_date then
    select * into v_shift from public.shifts s where s.id = new.shift_id;
    v_branch := coalesce(
      v_shift.branch_id,
      (select d.home_branch_id from public.doctors d where d.id = v_shift.doctor_id)
    );
    if new.doctor_id is distinct from v_shift.doctor_id
       or new.branch_id is distinct from v_branch
       or new.work_date is distinct from v_shift.shift_date then
      raise exception 'Attendance cannot be moved to another doctor, branch or date.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

comment on function app.guard_attendance_identity() is
  'BUG-01: refuses re-pointing an attendance row at another shift, doctor, branch, date or entity, except for the service role.';

revoke all on function app.guard_attendance_identity() from public, anon, authenticated;

-- Before-update triggers fire in name order, so this runs ahead of
-- stamp_attendance_from_shift and sees the values the caller sent.
create trigger attendance_identity_guard
  before update on public.attendance_records
  for each row execute function app.guard_attendance_identity();
