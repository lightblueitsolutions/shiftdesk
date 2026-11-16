-- Applied to the Sydney project on 2026-11-15 but never committed. Restored
-- verbatim from supabase_migrations.schema_migrations so that a fresh project
-- built from this folder matches production.
create or replace function public.can_decide_regularisation(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select app.can_decide_regularisation_for(r.doctor_id)
    from public.regularisation_requests r
    where r.id = p_request_id and r.entity_id = app.current_entity_id()
  ), false);
$$;
revoke all on function public.can_decide_regularisation(uuid) from public, anon;
grant execute on function public.can_decide_regularisation(uuid) to authenticated;
