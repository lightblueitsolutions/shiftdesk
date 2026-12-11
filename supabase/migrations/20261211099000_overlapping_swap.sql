-- BUG-12 (audit 11 Dec 2026): a two-way swap of shifts at the same time
-- always failed with 23P01 (shifts_no_doctor_overlap).
--
-- The plan's preferred fix, re-creating the exclusion constraint as
-- DEFERRABLE, needs a DROP CONSTRAINT, which the database tooling here
-- can't run without someone at the keyboard to confirm. This takes the
-- plan's other option instead: execute_swap moves overlapping shifts in
-- three steps. Non-overlapping swaps keep the single UPDATE.
--
-- Copied from 20261115180000_shift_request_workflow.sql (the only
-- definition; production matches apart from comments, checked 11 Dec 2026).

create or replace function app.execute_swap(p_swap_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.shift_swap_requests;
  a public.shifts;
  b public.shifts;
begin
  select * into w from public.shift_swap_requests where id = p_swap_id;
  a := app.movable_shift(w.requester_shift_id);
  if a.doctor_id <> w.requester_doctor_id then
    raise exception 'The requested shift has been reassigned since the swap was raised.' using errcode = '22023';
  end if;
  perform app.require_permanent_at(w.counterparty_doctor_id, a.branch_id);

  if w.counterparty_shift_id is not null then
    b := app.movable_shift(w.counterparty_shift_id);
    if b.doctor_id <> w.counterparty_doctor_id then
      raise exception 'The other shift has been reassigned since the swap was raised.' using errcode = '22023';
    end if;
    perform app.require_permanent_at(w.requester_doctor_id, b.branch_id);
    if tsrange(a.starts_at, a.ends_at) && tsrange(b.starts_at, b.ends_at) then
      -- BUG-12: shifts_no_doctor_overlap is checked row by row and isn't
      -- deferrable, so swapping two overlapping shifts in one UPDATE always
      -- failed: after the first row one doctor briefly held both. Park A
      -- outside the constraint (it only covers working rows), move B, then
      -- bring A back with its own times. All three steps are in this
      -- transaction; the audit log shows the parked step too.
      update public.shifts
      set doctor_id = w.counterparty_doctor_id, day_type = 'off_day', start_time = null, end_time = null, source = 'swap'
      where id = a.id;
      update public.shifts set doctor_id = w.requester_doctor_id, source = 'swap' where id = b.id;
      update public.shifts
      set day_type = 'working', start_time = a.start_time, end_time = a.end_time
      where id = a.id;
    else
      update public.shifts
      set doctor_id = case when id = a.id then w.counterparty_doctor_id else w.requester_doctor_id end,
          source = 'swap'
      where id in (a.id, b.id);
    end if;
  else
    update public.shifts set doctor_id = w.counterparty_doctor_id, source = 'swap' where id = a.id;
  end if;

  update public.shift_swap_requests set status = 'approved' where id = w.id;
end;
$$;
