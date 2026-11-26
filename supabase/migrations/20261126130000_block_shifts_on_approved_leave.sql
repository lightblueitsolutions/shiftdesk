-- B-02 (Demo audit, 22 Nov 2026): HR added a working shift for Dr3 on a day
-- of approved Casual Leave. It saved as a draft with no warning and could be
-- published, so a doctor on leave could be rostered and then shown as a
-- no-show or paid wrongly.
--
-- A trigger refuses any working shift for a doctor on a date covered by an
-- approved leave request: a new shift, a day turned back to working, or a
-- shift moved (date or doctor) onto a leave day, which covers swaps and open
-- offers too. Restoring a day from 'leave' is allowed, because that is how
-- withdrawing approved leave puts the roster back.

create or replace function app.guard_shift_on_approved_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if new.day_type <> 'working' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.day_type = 'leave' then
      return new; -- leave withdrawn: the roster goes back
    end if;
    if old.day_type = 'working' and old.shift_date = new.shift_date and old.doctor_id = new.doctor_id then
      return new; -- times or branch edited on a day that was already fine
    end if;
  end if;

  if exists (
    select 1
    from public.leave_request_dates ld
    join public.leave_requests lr on lr.id = ld.request_id
    where ld.doctor_id = new.doctor_id
      and ld.leave_date = new.shift_date
      and lr.status = 'approved'
  ) then
    select d.full_name into v_name from public.doctors d where d.id = new.doctor_id;
    raise exception '% is on approved leave on %. Withdraw or reject the leave first, or roster someone else.',
      coalesce(v_name, 'This doctor'), to_char(new.shift_date, 'Dy DD Mon')
      using errcode = '22023';
  end if;
  return new;
end;
$$;

comment on function app.guard_shift_on_approved_leave() is
  'B-02: no working shift on a day of approved leave. Restoring a leave day (withdrawal) is allowed.';

create trigger guard_shift_on_approved_leave
  before insert or update of day_type, shift_date, doctor_id on public.shifts
  for each row execute function app.guard_shift_on_approved_leave();
