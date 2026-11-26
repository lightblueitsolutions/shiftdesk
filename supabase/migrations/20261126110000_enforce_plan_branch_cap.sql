-- B-01 (Demo audit, 22 Nov 2026): a Desk tenant (1 branch) added a third
-- active branch with no warning. The Subscription panel showed "2 of 1" but
-- nothing enforced the cap, so a tenant could use more branches than it pays
-- for.
--
-- Enforced in the database so no form, import or direct API call can get
-- round it. Caps per tier match the Subscription panel and the platform
-- tenant form (src/app/app/settings/subscription.tsx): desk 1, ward 3,
-- campus 15, enterprise uncapped. Only adding an active branch, or
-- re-activating one, is checked; a tenant already over the cap keeps what it
-- has, and deactivating is always allowed. Platform admins and service-role
-- writes (provisioning) are not capped here: they set the plan itself.

create or replace function app.branch_cap_for_tier(p_tier public.subscription_tier)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_tier
    when 'desk' then 1
    when 'ward' then 3
    when 'campus' then 15
    else null
  end;
$$;

create or replace function app.guard_plan_branch_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cap    integer;
  v_active integer;
begin
  if not new.is_active then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.is_active then
    return new;
  end if;
  if auth.uid() is null or (select app.is_platform_admin()) then
    return new;
  end if;

  select app.branch_cap_for_tier(e.subscription_tier) into v_cap
  from public.entities e where e.id = new.entity_id;
  if v_cap is null then
    return new;
  end if;

  select count(*) into v_active
  from public.branches b
  where b.entity_id = new.entity_id and b.is_active and b.id <> new.id;

  if v_active >= v_cap then
    raise exception 'Your plan allows % active branch%. Upgrade the plan, or deactivate a branch first.',
      v_cap, case when v_cap = 1 then '' else 'es' end
      using errcode = 'P0402';
  end if;
  return new;
end;
$$;

comment on function app.guard_plan_branch_cap() is
  'B-01: refuses adding or re-activating a branch beyond the subscription tier''s branch cap. Platform admins and service role are exempt.';

create trigger guard_plan_branch_cap
  before insert or update of is_active on public.branches
  for each row execute function app.guard_plan_branch_cap();
