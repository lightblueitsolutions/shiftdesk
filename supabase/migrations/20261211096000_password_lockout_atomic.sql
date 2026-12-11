-- BUG-09 (audit 11 Dec 2026): the password lockout was easy to get around.
--
--   * It was keyed on sha256(typed text), so a username, its email and each
--     phone format (+91…, 91…, 0…, bare) each got their own 5 tries.
--   * The lock was checked before the failure was recorded, so 50 parallel
--     requests all saw a count of 0 and all reached Supabase Auth.
--   * There was no per-IP limit, and platform-admin sign-in had no lockout.
--
-- register_password_attempt() now books the attempt BEFORE the password is
-- checked, under an advisory lock per key, so the count includes every
-- in-flight request and can never be raced past p_max. A successful sign-in
-- clears only its own booked rows; earlier failures still count.

alter table public.sign_in_password_attempts
  add column cleared_at timestamptz;

comment on table public.sign_in_password_attempts is
  'One row per password sign-in attempt and lockout key, booked before the password is checked. Rows with cleared_at null are failures (or attempts still in flight) and count towards the 15-minute lockout (BUG-09).';
comment on column public.sign_in_password_attempts.identity_hash is
  'Lockout key: sha256 of the typed identity, of ''account:'' || users.id for a resolved account, or of ''platform:'' || email for platform admins. Never the value itself.';
comment on column public.sign_in_password_attempts.cleared_at is
  'Set when this attempt signed in successfully, so it stops counting as a failure.';

-- Books one attempt for each key and returns the new row ids, or NULL when
-- any key, or the IP, has already reached its limit in the window (nothing
-- is booked then). Keys are locked in sorted order so two callers sharing
-- keys can't deadlock.
create or replace function public.register_password_attempt(
  p_keys text[],
  p_ip text,
  p_max integer,
  p_max_per_ip integer,
  p_window_minutes integer
)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(mins => p_window_minutes);
  v_key text;
  v_ids uuid[] := '{}';
  v_id uuid;
begin
  if p_keys is null or cardinality(p_keys) = 0 then
    raise exception 'At least one lockout key is needed.' using errcode = '22023';
  end if;

  for v_key in select distinct k from unnest(p_keys) k order by k loop
    perform pg_advisory_xact_lock(hashtextextended('pw:' || v_key, 0));
  end loop;
  if p_ip is not null then
    perform pg_advisory_xact_lock(hashtextextended('pwip:' || p_ip, 0));
  end if;

  if exists (
    select 1
    from unnest(p_keys) k
    where (
      select count(*) from public.sign_in_password_attempts a
      where a.identity_hash = k and a.cleared_at is null and a.created_at >= v_since
    ) >= p_max
  ) then
    return null;
  end if;

  if p_ip is not null and (
    select count(*) from public.sign_in_password_attempts a
    where a.ip = p_ip and a.cleared_at is null and a.created_at >= v_since
  ) >= p_max_per_ip then
    return null;
  end if;

  for v_key in select distinct k from unnest(p_keys) k loop
    insert into public.sign_in_password_attempts (identity_hash, ip)
    values (v_key, p_ip)
    returning id into v_id;
    v_ids := v_ids || v_id;
  end loop;

  return v_ids;
end;
$$;

comment on function public.register_password_attempt(text[], text, integer, integer, integer) is
  'BUG-09: atomically checks and books a password attempt for every lockout key. NULL = locked out.';

create or replace function public.clear_password_attempts(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.sign_in_password_attempts
  set cleared_at = now()
  where id = any (p_ids) and cleared_at is null;
$$;

comment on function public.clear_password_attempts(uuid[]) is
  'BUG-09: marks the attempts booked for a sign-in that succeeded.';

revoke all on function public.register_password_attempt(text[], text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.clear_password_attempts(uuid[]) from public, anon, authenticated;
grant execute on function public.register_password_attempt(text[], text, integer, integer, integer) to service_role;
grant execute on function public.clear_password_attempts(uuid[]) to service_role;
