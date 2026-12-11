-- BUG-10 (audit 11 Dec 2026): two request functions compared a possibly
-- NULL doctor id with "is distinct from app.current_doctor_id()". For a staff
-- login both sides are NULL, the comparison is false, and the permission
-- check after "and not" never ran.
--
--   * withdraw_offer: exploitable. Any staff login with no permissions could
--     withdraw any staff-posted offer through rpc('withdraw_offer').
--   * claim_offer: p_doctor_id is caller-supplied; NULL currently fails
--     later in require_permanent_at, but the ownership test should not rely
--     on that.
--
-- The other functions with the same pattern (apply_leave, withdraw_leave,
-- withdraw_regularisation, request_swap, respond_swap, withdraw_swap) compare
-- a NOT NULL column or a row already checked to exist, so they can't hit it.
--
-- Copied from 20261115180000_shift_request_workflow.sql (the only
-- definition; production matches apart from comments, checked 11 Dec 2026).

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
  -- BUG-10: "is distinct from" is false when both sides are NULL, which a
  -- staff login (no doctor) passing p_doctor_id = NULL would hit.
  if not (
       (p_doctor_id is not null and p_doctor_id = app.current_doctor_id())
       or app.can_manage_requests_for(p_doctor_id)
     ) then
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
  -- BUG-10: a staff-posted offer has posted_by_doctor_id NULL and a staff
  -- login's current_doctor_id() is NULL; "NULL is distinct from NULL" is
  -- false, so the permission test never ran and any staff login could
  -- withdraw any staff-posted offer.
  if not (
       (o.posted_by_doctor_id is not null and o.posted_by_doctor_id = app.current_doctor_id())
       or app.can_manage_requests_for(s.doctor_id)
     ) then
    raise exception 'You cannot withdraw this offer.' using errcode = '42501';
  end if;
  update public.shift_offer_claims set status = 'withdrawn' where offer_id = o.id and status in ('pending', 'won');
  update public.shift_offers set status = 'withdrawn', withdrawn_at = now() where id = o.id;
end;
$$;
