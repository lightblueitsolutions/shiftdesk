-- BUG-20 (audit 11 Dec 2026): a "suspended" subscription restricted nothing.
-- Settings said "Access is limited until the subscription is renewed", but
-- no code read subscription_status.
--
-- Ibrahim's decision (11 Dec 2026): a suspended or cancelled clinic is
-- read-only. People can still sign in, view, export, and clock in and out,
-- so no attendance is lost; every other change is refused.
--
-- Enforced by one trigger on every tenant table except attendance_records
-- (clock in/out), audit_logs, push_subscriptions (a device, not tenant
-- data) and the platform-owned entity_* tables. A trigger rather than RLS
-- WITH CHECK, so it also covers writes made inside SECURITY DEFINER RPCs
-- (apply_leave, decide_swap, calculate_wage_period, ...), which bypass RLS
-- but still carry the caller's JWT.
--
-- Only signed-in callers are refused. The service role (cron, the doctor's
-- own check-in path, notification dispatch) has no auth.uid() and passes,
-- so nightly jobs never fail on a suspended tenant. A platform admin passes
-- too, to fix data for a clinic before it renews.

create or replace function app.entity_is_writable(p_entity_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.entities e
    where e.id = p_entity_id
      and e.subscription_status in ('suspended', 'cancelled')
  );
$$;

comment on function app.entity_is_writable(uuid) is
  'False while the entity''s subscription is suspended or cancelled (BUG-20): the clinic is read-only apart from attendance.';

revoke all on function app.entity_is_writable(uuid) from public, anon;
grant execute on function app.entity_is_writable(uuid) to authenticated, service_role;

create or replace function app.guard_entity_writable()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_entity_id uuid := case when tg_op = 'DELETE' then old.entity_id else new.entity_id end;
begin
  if auth.uid() is null or (select app.is_platform_admin()) then
    return coalesce(new, old);
  end if;

  -- People may still keep their own profile current (name, phone) while
  -- suspended; guard_user_write already stops them changing their own role.
  -- Nested so old.id is only read on users (some guarded tables have no id).
  if tg_table_name = 'users' and tg_op = 'UPDATE' then
    if old.id = (select app.current_user_id()) then
      return new;
    end if;
  end if;

  if not (select app.entity_is_writable(v_entity_id)) then
    raise exception 'Your clinic''s ShiftDesk subscription is suspended: you can view records and clock in or out, but changes are paused until it is renewed.'
      using errcode = '42501';
  end if;

  return coalesce(new, old);
end;
$$;

comment on function app.guard_entity_writable() is
  'BUG-20: refuses writes by signed-in users while their entity is suspended or cancelled. Not attached to attendance_records.';

do $$
declare
  t text;
begin
  foreach t in array array[
    'branch_approval_rules', 'branch_checkin_locations', 'branches',
    'channel_templates', 'doctor_branch_rates', 'doctor_branches',
    'doctor_feedback', 'doctors', 'fee_calculations', 'fee_line_items',
    'incentive_types', 'leave_request_dates', 'leave_requests',
    'message_channel_settings', 'message_templates', 'notification_rules',
    'regularisation_requests', 'role_permissions', 'roles', 'round_off_bands',
    'shift_offer_claims', 'shift_offers', 'shift_presets',
    'shift_swap_requests', 'shift_template_days', 'shift_templates', 'shifts',
    'user_branches', 'users', 'wage_periods'
  ] loop
    execute format(
      'create trigger guard_entity_writable before insert or update or delete on public.%I
         for each row execute function app.guard_entity_writable()', t);
  end loop;
end $$;
