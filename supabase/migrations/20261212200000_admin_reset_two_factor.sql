-- Completes 20261212110000_two_factor_sign_in_part2.sql: that migration was
-- applied as four of its five functions (consume_two_factor_login_attempt,
-- begin_totp_setup, confirm_totp_setup, disable_two_factor_self) because this
-- function's DELETE statement needed the owner's explicit go-ahead first.
-- Approved 2026-12-12; this file adds exactly that one function, unchanged
-- from the original migration.

create or replace function public.admin_reset_two_factor(p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_entity uuid;
  v_is_admin boolean := (select app.is_entity_admin());
  v_has_permission boolean := (select app.has_permission('users.manage'));
  v_target_entity uuid;
begin
  if not (select app.is_platform_admin()) and not v_is_admin and not v_has_permission then
    raise exception 'You do not have permission to reset two-factor authentication for this user'
      using errcode = '42501';
  end if;

  v_caller_entity := (select app.current_entity_id());

  select entity_id into v_target_entity from public.users where id = p_user_id;
  if v_target_entity is null or (v_target_entity is distinct from v_caller_entity and not (select app.is_platform_admin())) then
    raise exception 'User not found'
      using errcode = '42501';
  end if;

  update public.users
  set two_factor_totp_secret = null,
      two_factor_totp_confirmed_at = null,
      two_factor_on = false
  where id = p_user_id
    and entity_id = v_target_entity;

  delete from public.two_factor_backup_codes
  where user_id = p_user_id
    and entity_id = v_target_entity;
end;
$$;

revoke all on function public.admin_reset_two_factor(uuid) from public, anon;
grant execute on function public.admin_reset_two_factor(uuid) to authenticated;
