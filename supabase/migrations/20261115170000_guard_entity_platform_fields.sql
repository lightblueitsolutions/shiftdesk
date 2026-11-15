-- Tenants edit their own organisation settings, but billing and platform
-- identity belong to Light Blue. Without this, anyone holding
-- settings.organisation.manage could raise their own subscription tier or
-- lift a suspension through the API.
create or replace function app.guard_entity_platform_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not app.is_platform_admin() and (
       new.subscription_tier is distinct from old.subscription_tier
    or new.subscription_status is distinct from old.subscription_status
    or new.subscription_started_on is distinct from old.subscription_started_on
    or new.grace_until is distinct from old.grace_until
    or new.is_active is distinct from old.is_active
    or new.shiftdesk_company_id is distinct from old.shiftdesk_company_id
  ) then
    raise exception 'Subscription and platform fields are managed by Light Blue.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger guard_entity_platform_fields
before update on public.entities
for each row execute function app.guard_entity_platform_fields();
