-- Shift swap and open shift offer workflows (spec section 7).
--
-- SECURITY DEFINER for the same reason as leave: carrying out a swap or an
-- offer moves a shift to another doctor, and the staff deciding it need not
-- hold schedule.manage. Each function checks its caller against the RLS
-- helpers first and pins every row to the caller's entity. The exclusion
-- constraint on shifts still refuses any move that would double-book a
-- doctor, whatever the path.
--
-- Rules carried out here:
--   * both features obey the entity switches in Settings;
--   * swaps are Permanent-to-Permanent; offers are claimed by Permanent
--     doctors assigned to the shift's branch;
--   * a swap expires 48 hours after it is raised or 1 hour before the
--     earlier shift starts, whichever is sooner; an offer expires when its
--     shift starts;
--   * a shift that has started, or has attendance recorded, cannot move.

create or replace function app.can_manage_requests_for(p_doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select app.is_entity_admin())
      or (
        ((select app.is_approver()) or (select app.has_permission('requests.manage')))
        and (select app.doctor_in_user_branches(p_doctor_id))
      );
$$;

-- A working shift that can still change hands, locked for the caller.
create or replace function app.movable_shift(p_shift_id uuid)
returns public.shifts
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.shifts;
begin
  select * into s from public.shifts
  where id = p_shift_id and entity_id = app.current_entity_id()
  for update;
  if s.id is null or s.day_type <> 'working' then
    raise exception 'That shift is no longer on the roster.' using errcode = '22023';
  end if;
  if s.starts_at <= (now() at time zone (select e.timezone from public.entities e where e.id = s.entity_id)) then
    raise exception 'The shift on % has already started.', to_char(s.shift_date, 'DD Mon') using errcode = '22023';
  end if;
  if exists (select 1 from public.attendance_records a where a.shift_id = s.id and a.actual_in_at is not null) then
    raise exception 'Attendance is already recorded for the shift on %.', to_char(s.shift_date, 'DD Mon') using errcode = '22023';
  end if;
  return s;
end;
$$;

create or replace function app.require_permanent_at(p_doctor_id uuid, p_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.doctors d
    join public.doctor_branches db on db.doctor_id = d.id and db.branch_id = p_branch_id
    where d.id = p_doctor_id and d.entity_id = app.current_entity_id()
      and d.is_active and d.category_code = 'permanent'
  ) then
    raise exception 'Only an active Permanent doctor assigned to that branch can take the shift.' using errcode = '22023';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Swaps
-- ---------------------------------------------------------------------------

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
    update public.shifts
    set doctor_id = case when id = a.id then w.counterparty_doctor_id else w.requester_doctor_id end,
        source = 'swap'
    where id in (a.id, b.id);
  else
    update public.shifts set doctor_id = w.counterparty_doctor_id, source = 'swap' where id = a.id;
  end if;

  update public.shift_swap_requests set status = 'approved' where id = w.id;
end;
$$;

-- Moves a swap past the gates the entity has switched off.
create or replace function app.advance_swap(p_swap_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.shift_swap_requests;
  e public.entities;
begin
  select * into w from public.shift_swap_requests where id = p_swap_id;
  select * into e from public.entities where id = w.entity_id;
  if w.status = 'pending_counterparty' and not e.shift_swap_requires_counterparty_approval then
    update public.shift_swap_requests set status = 'pending_approver', counterparty_decided_at = now() where id = w.id;
    w.status := 'pending_approver';
  end if;
  if w.status = 'pending_approver' and not e.shift_swap_requires_approver_approval then
    perform app.execute_swap(w.id);
  end if;
end;
$$;

create or replace function app.open_swap(p_swap_id uuid)
returns public.shift_swap_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.shift_swap_requests;
begin
  select * into w from public.shift_swap_requests
  where id = p_swap_id and entity_id = app.current_entity_id() for update;
  if w.id is null then
    raise exception 'That swap no longer exists.' using errcode = '22023';
  end if;
  if w.status in ('pending_counterparty', 'pending_approver') and w.expires_at <= now() then
    update public.shift_swap_requests set status = 'expired' where id = w.id;
    raise exception 'This swap expired before it was decided.' using errcode = '22023';
  end if;
  return w;
end;
$$;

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

-- The other doctor's answer (or staff recording it for them).
create or replace function public.respond_swap(p_swap_id uuid, p_accept boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.shift_swap_requests;
begin
  w := app.open_swap(p_swap_id);
  if w.status <> 'pending_counterparty' then
    raise exception 'This swap is not waiting for the other doctor.' using errcode = '22023';
  end if;
  if w.counterparty_doctor_id is distinct from app.current_doctor_id() and not app.can_manage_requests_for(w.counterparty_doctor_id) then
    raise exception 'You cannot answer for this doctor.' using errcode = '42501';
  end if;
  if p_accept then
    update public.shift_swap_requests set status = 'pending_approver', counterparty_decided_at = now() where id = w.id;
    perform app.advance_swap(w.id);
  else
    update public.shift_swap_requests
    set status = 'rejected', counterparty_decided_at = now(), rejection_reason = nullif(btrim(p_reason), '')
    where id = w.id;
  end if;
end;
$$;

create or replace function public.decide_swap(p_swap_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.shift_swap_requests;
begin
  w := app.open_swap(p_swap_id);
  if w.status <> 'pending_approver' then
    raise exception 'This swap is not waiting for an approver.' using errcode = '22023';
  end if;
  if not app.can_manage_requests_for(w.requester_doctor_id) then
    raise exception 'You cannot decide this swap.' using errcode = '42501';
  end if;
  update public.shift_swap_requests
  set approver_user_id = app.current_user_id(), approver_decided_at = now(),
      rejection_reason = case when p_approve then null else nullif(btrim(p_reason), '') end,
      status = case when p_approve then status else 'rejected' end
  where id = w.id;
  if p_approve then
    perform app.execute_swap(w.id);
  end if;
end;
$$;

create or replace function public.withdraw_swap(p_swap_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.shift_swap_requests;
begin
  w := app.open_swap(p_swap_id);
  if w.status not in ('pending_counterparty', 'pending_approver') then
    raise exception 'Only a pending swap can be withdrawn.' using errcode = '22023';
  end if;
  if w.requester_doctor_id is distinct from app.current_doctor_id() and not app.can_manage_requests_for(w.requester_doctor_id) then
    raise exception 'You cannot withdraw this swap.' using errcode = '42501';
  end if;
  update public.shift_swap_requests set status = 'withdrawn', withdrawn_at = now() where id = w.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Open shift offers
-- ---------------------------------------------------------------------------

create or replace function app.open_offer(p_offer_id uuid)
returns public.shift_offers
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.shift_offers;
begin
  select * into o from public.shift_offers
  where id = p_offer_id and entity_id = app.current_entity_id() for update;
  if o.id is null then
    raise exception 'That offer no longer exists.' using errcode = '22023';
  end if;
  if o.status in ('open', 'claimed') and o.expires_at <= now() then
    update public.shift_offers set status = 'expired' where id = o.id;
    raise exception 'This offer expired when its shift started.' using errcode = '22023';
  end if;
  return o;
end;
$$;

create or replace function public.post_offer(p_shift_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.entities;
  s public.shifts;
  v_doctor uuid := app.current_doctor_id();
  v_id uuid;
begin
  select * into e from public.entities where id = app.current_entity_id();
  if e.id is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;
  if not e.shift_offer_enabled then
    raise exception 'Open shift offers are switched off in Settings.' using errcode = '22023';
  end if;
  s := app.movable_shift(p_shift_id);
  if v_doctor is not null and v_doctor = s.doctor_id then
    if e.shift_offer_initiator_mode = 'staff_only' then
      raise exception 'Only staff can post offers.' using errcode = '42501';
    end if;
  elsif app.can_manage_requests_for(s.doctor_id) then
    if e.shift_offer_initiator_mode = 'doctor_only' then
      raise exception 'Only the doctor can offer their own shift.' using errcode = '42501';
    end if;
    v_doctor := null;
  else
    raise exception 'You cannot offer this shift.' using errcode = '42501';
  end if;

  insert into public.shift_offers (entity_id, shift_id, branch_id, posted_by_user_id, posted_by_doctor_id, expires_at, note)
  values (
    e.id, s.id, s.branch_id,
    case when v_doctor is null then app.current_user_id() end, v_doctor,
    s.starts_at at time zone e.timezone, nullif(btrim(p_note), '')
  ) returning id into v_id;
  return v_id;
end;
$$;

-- First valid claim wins; later claims are kept as lost, for the record.
create or replace function public.claim_offer(p_offer_id uuid, p_doctor_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.shift_offers;
  s public.shifts;
begin
  o := app.open_offer(p_offer_id);
  if o.status not in ('open', 'claimed') then
    raise exception 'This offer is closed.' using errcode = '22023';
  end if;
  if p_doctor_id is distinct from app.current_doctor_id() and not app.can_manage_requests_for(p_doctor_id) then
    raise exception 'You cannot claim for this doctor.' using errcode = '42501';
  end if;
  select * into s from public.shifts where id = o.shift_id;
  if p_doctor_id = s.doctor_id then
    raise exception 'That doctor already holds this shift.' using errcode = '22023';
  end if;
  perform app.require_permanent_at(p_doctor_id, o.branch_id);
  if exists (
    select 1 from public.shifts x
    where x.doctor_id = p_doctor_id and x.day_type = 'working'
      and tsrange(x.starts_at, x.ends_at) && tsrange(s.starts_at, s.ends_at)
  ) then
    raise exception 'That doctor already has a shift at that time.' using errcode = '22023';
  end if;

  insert into public.shift_offer_claims (entity_id, offer_id, doctor_id, status)
  values (o.entity_id, o.id, p_doctor_id, case when o.status = 'open' then 'won'::public.claim_status else 'lost'::public.claim_status end)
  on conflict (offer_id, doctor_id) do nothing;
  if o.status = 'open' then
    update public.shift_offers set status = 'claimed' where id = o.id;
  end if;
end;
$$;

create or replace function public.confirm_offer(p_offer_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.shift_offers;
  s public.shifts;
  v_winner uuid;
begin
  o := app.open_offer(p_offer_id);
  if o.status <> 'claimed' then
    raise exception 'This offer has no claim to confirm.' using errcode = '22023';
  end if;
  select * into s from public.shifts where id = o.shift_id;
  if not app.can_manage_requests_for(s.doctor_id) then
    raise exception 'You cannot confirm this offer.' using errcode = '42501';
  end if;
  select doctor_id into v_winner from public.shift_offer_claims where offer_id = o.id and status = 'won';

  if not p_approve then
    -- Turn the winner down; the next claimant in line, if any, wins.
    update public.shift_offer_claims set status = 'lost' where offer_id = o.id and status = 'won';
    update public.shift_offer_claims c set status = 'won'
    where c.id = (select id from public.shift_offer_claims where offer_id = o.id and status = 'lost' and doctor_id <> v_winner order by claimed_at limit 1);
    if not found then
      update public.shift_offers set status = 'open' where id = o.id;
    end if;
    return;
  end if;

  s := app.movable_shift(o.shift_id);
  perform app.require_permanent_at(v_winner, o.branch_id);
  update public.shifts set doctor_id = v_winner, source = 'offer' where id = s.id;
  update public.shift_offers set status = 'confirmed', approver_user_id = app.current_user_id(), confirmed_at = now() where id = o.id;
end;
$$;

create or replace function public.withdraw_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.shift_offers;
  s public.shifts;
begin
  o := app.open_offer(p_offer_id);
  if o.status not in ('open', 'claimed') then
    raise exception 'Only a live offer can be withdrawn.' using errcode = '22023';
  end if;
  select * into s from public.shifts where id = o.shift_id;
  if o.posted_by_doctor_id is distinct from app.current_doctor_id() and not app.can_manage_requests_for(s.doctor_id) then
    raise exception 'You cannot withdraw this offer.' using errcode = '42501';
  end if;
  update public.shift_offer_claims set status = 'withdrawn' where offer_id = o.id and status in ('pending', 'won');
  update public.shift_offers set status = 'withdrawn', withdrawn_at = now() where id = o.id;
end;
$$;

revoke all on function app.can_manage_requests_for(uuid) from public, anon;
revoke all on function app.movable_shift(uuid) from public, anon, authenticated;
revoke all on function app.require_permanent_at(uuid, uuid) from public, anon, authenticated;
revoke all on function app.execute_swap(uuid) from public, anon, authenticated;
revoke all on function app.advance_swap(uuid) from public, anon, authenticated;
revoke all on function app.open_swap(uuid) from public, anon, authenticated;
revoke all on function app.open_offer(uuid) from public, anon, authenticated;
grant execute on function app.can_manage_requests_for(uuid) to authenticated;

revoke all on function public.request_swap(uuid, uuid, uuid, text) from public, anon;
revoke all on function public.respond_swap(uuid, boolean, text) from public, anon;
revoke all on function public.decide_swap(uuid, boolean, text) from public, anon;
revoke all on function public.withdraw_swap(uuid) from public, anon;
revoke all on function public.post_offer(uuid, text) from public, anon;
revoke all on function public.claim_offer(uuid, uuid) from public, anon;
revoke all on function public.confirm_offer(uuid, boolean) from public, anon;
revoke all on function public.withdraw_offer(uuid) from public, anon;
grant execute on function public.request_swap(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.respond_swap(uuid, boolean, text) to authenticated;
grant execute on function public.decide_swap(uuid, boolean, text) to authenticated;
grant execute on function public.withdraw_swap(uuid) to authenticated;
grant execute on function public.post_offer(uuid, text) to authenticated;
grant execute on function public.claim_offer(uuid, uuid) to authenticated;
grant execute on function public.confirm_offer(uuid, boolean) to authenticated;
grant execute on function public.withdraw_offer(uuid) to authenticated;
