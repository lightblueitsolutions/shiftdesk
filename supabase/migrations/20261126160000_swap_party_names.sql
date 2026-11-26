-- Demo audit 2.20: the swap notice said "A doctor" instead of the
-- colleague's name. Doctors RLS shows a doctor only their own row, so the
-- embedded requester/counterparty came back null for the other party. These
-- computed fields return just the two names for a swap the caller can
-- already read; both doctors are party to it and know each other anyway.

create or replace function public.requester_name(r public.shift_swap_requests)
returns text language sql stable security definer set search_path = ''
as $$ select d.full_name from public.doctors d where d.id = r.requester_doctor_id and d.entity_id = r.entity_id $$;

create or replace function public.counterparty_name(r public.shift_swap_requests)
returns text language sql stable security definer set search_path = ''
as $$ select d.full_name from public.doctors d where d.id = r.counterparty_doctor_id and d.entity_id = r.entity_id $$;

revoke all on function public.requester_name(public.shift_swap_requests) from public, anon;
revoke all on function public.counterparty_name(public.shift_swap_requests) from public, anon;
grant execute on function public.requester_name(public.shift_swap_requests) to authenticated;
grant execute on function public.counterparty_name(public.shift_swap_requests) to authenticated;
