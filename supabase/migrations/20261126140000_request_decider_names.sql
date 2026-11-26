-- B-17 (Demo audit): the same decision showed three different deciders. The
-- doctor's notification said "by a manager", HR's view named "Test HR
-- Assistant", and the detail page named nobody. The name came from an
-- embedded users row, and users RLS (rightly) hides other staff from a
-- doctor, so the embed came back null for exactly the person it was about.
--
-- These PostgREST computed fields return just the decider's name for a
-- request row the caller can already read (RLS on the request decides that).
-- They expose a colleague's name, nothing else. Complaints are deliberately
-- not covered: who logged or shared one must stay hidden from the doctor.

create or replace function public.approver_name(r public.leave_requests)
returns text language sql stable security definer set search_path = ''
as $$ select u.full_name from public.users u where u.id = r.approver_user_id and u.entity_id = r.entity_id $$;

create or replace function public.first_approver_name(r public.leave_requests)
returns text language sql stable security definer set search_path = ''
as $$ select u.full_name from public.users u where u.id = r.first_approver_user_id and u.entity_id = r.entity_id $$;

create or replace function public.approver_name(r public.regularisation_requests)
returns text language sql stable security definer set search_path = ''
as $$ select u.full_name from public.users u where u.id = r.approver_user_id and u.entity_id = r.entity_id $$;

create or replace function public.first_approver_name(r public.regularisation_requests)
returns text language sql stable security definer set search_path = ''
as $$ select u.full_name from public.users u where u.id = r.first_approver_user_id and u.entity_id = r.entity_id $$;

create or replace function public.approver_name(r public.shift_swap_requests)
returns text language sql stable security definer set search_path = ''
as $$ select u.full_name from public.users u where u.id = r.approver_user_id and u.entity_id = r.entity_id $$;

create or replace function public.approver_name(r public.shift_offers)
returns text language sql stable security definer set search_path = ''
as $$ select u.full_name from public.users u where u.id = r.approver_user_id and u.entity_id = r.entity_id $$;

revoke all on function public.approver_name(public.leave_requests) from public, anon;
revoke all on function public.first_approver_name(public.leave_requests) from public, anon;
revoke all on function public.approver_name(public.regularisation_requests) from public, anon;
revoke all on function public.first_approver_name(public.regularisation_requests) from public, anon;
revoke all on function public.approver_name(public.shift_swap_requests) from public, anon;
revoke all on function public.approver_name(public.shift_offers) from public, anon;
grant execute on function public.approver_name(public.leave_requests) to authenticated;
grant execute on function public.first_approver_name(public.leave_requests) to authenticated;
grant execute on function public.approver_name(public.regularisation_requests) to authenticated;
grant execute on function public.first_approver_name(public.regularisation_requests) to authenticated;
grant execute on function public.approver_name(public.shift_swap_requests) to authenticated;
grant execute on function public.approver_name(public.shift_offers) to authenticated;
