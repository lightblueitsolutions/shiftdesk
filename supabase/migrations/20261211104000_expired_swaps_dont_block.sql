-- BUG-27 (audit 11 Dec 2026): an expired-but-not-yet-swept swap blocked new
-- swaps on the same shifts for up to a day. open_swap sets status 'expired'
-- and then raises, which rolls the flip back, so only the nightly sweep
-- persists it; request_swap's duplicate check still saw the row as pending.
--
-- (Offers can't hit this: an offer expires when its shift starts, and a
-- started shift can't be offered again.)
--
-- Copied from 20261115180000_shift_request_workflow.sql (the only
-- definition; production matches apart from comments, checked 11 Dec 2026).

create or replace function public.request_swap(p_requester_shift_id uuid, p_counterparty_doctor_id uuid, p_counterparty_shift_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.entities;
  a public.shifts;
  b public.shifts;
  v_expires timestamptz;
  v_id uuid;
begin
  select * into e from public.entities where id = app.current_entity_id();
  if e.id is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if not e.shift_swap_enabled then
    raise exception 'Shift swaps are switched off in Settings.' using errcode = '22023';
  end if;

  a := app.movable_shift(p_requester_shift_id);
  if a.doctor_id is distinct from app.current_doctor_id() and not app.can_manage_requests_for(a.doctor_id) then
    raise exception 'You cannot raise a swap for this doctor.' using errcode = '42501';
  end if;
  if p_counterparty_doctor_id = a.doctor_id then
    raise exception 'Choose a different doctor.' using errcode = '22023';
  end if;
  perform app.require_permanent_at(a.doctor_id, a.branch_id);
  perform app.require_permanent_at(p_counterparty_doctor_id, a.branch_id);

  v_expires := least(now() + interval '48 hours', (a.starts_at at time zone e.timezone) - interval '1 hour');
  if p_counterparty_shift_id is not null then
    b := app.movable_shift(p_counterparty_shift_id);
    if b.doctor_id <> p_counterparty_doctor_id then
      raise exception 'That shift belongs to another doctor.' using errcode = '22023';
    end if;
    perform app.require_permanent_at(a.doctor_id, b.branch_id);
    v_expires := least(v_expires, (b.starts_at at time zone e.timezone) - interval '1 hour');
  end if;
  if v_expires <= now() then
    raise exception 'Too close to the shift: a swap must be raised more than an hour before it starts.' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.shift_swap_requests w
    where w.status in ('pending_counterparty', 'pending_approver')
      -- BUG-27: a swap past its expiry only becomes 'expired' in the nightly
      -- sweep (open_swap's own flip is rolled back by its raise), so it must
      -- not block a new swap in the meantime.
      and w.expires_at > now()
      and (w.requester_shift_id in (a.id, p_counterparty_shift_id) or w.counterparty_shift_id in (a.id, p_counterparty_shift_id))
  ) then
    raise exception 'One of these shifts is already in a pending swap.' using errcode = '23505';
  end if;

  insert into public.shift_swap_requests (
    entity_id, requester_doctor_id, requester_shift_id, counterparty_doctor_id, counterparty_shift_id, expires_at, note
  ) values (
    e.id, a.doctor_id, a.id, p_counterparty_doctor_id, p_counterparty_shift_id, v_expires, nullif(btrim(p_note), '')
  ) returning id into v_id;

  perform app.advance_swap(v_id);
  return v_id;
end;
$$;

