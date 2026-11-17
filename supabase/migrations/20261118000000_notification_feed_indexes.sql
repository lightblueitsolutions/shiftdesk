-- The dashboard's Notifications tile reads each request table by
-- "touched in the last 7 days, newest first", per entity. The existing
-- indexes all lead with status or created_at, so this read would scan.
create index if not exists leave_requests_entity_updated_idx on public.leave_requests (entity_id, updated_at desc);
create index if not exists regularisation_requests_entity_updated_idx on public.regularisation_requests (entity_id, updated_at desc);
create index if not exists shift_swap_requests_entity_updated_idx on public.shift_swap_requests (entity_id, updated_at desc);
create index if not exists shift_offers_entity_updated_idx on public.shift_offers (entity_id, updated_at desc);
