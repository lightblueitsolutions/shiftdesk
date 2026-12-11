-- BUG-14 (audit 11 Dec 2026): turning down an offer's winner could bring
-- back a doctor who had already been turned down. Rejected winners were
-- set back to 'lost', and the next winner was the earliest 'lost' claim
-- other than the current winner: with claims X and Y, reject X -> Y wins,
-- reject Y -> X wins again, and the offer never reopened.

alter type public.claim_status add value if not exists 'rejected';

-- Copied from 20261115180000_shift_request_workflow.sql (the only
-- definition; production matches apart from comments, checked 11 Dec 2026).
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
    -- BUG-14: a turned-down claim is 'rejected', not 'lost', so it can never
    -- be picked again. With two claimants the old code alternated between
    -- them forever and the offer never reopened.
    update public.shift_offer_claims set status = 'rejected' where offer_id = o.id and status = 'won';
    update public.shift_offer_claims c set status = 'won'
    where c.id = (select id from public.shift_offer_claims where offer_id = o.id and status = 'lost' order by claimed_at limit 1);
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
