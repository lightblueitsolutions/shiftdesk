-- BUG-16 (audit 11 Dec 2026): two quick submits of the same leave both
-- passed the duplicate-date and quota checks (check-then-insert) and made
-- two requests. apply_leave now takes a per-doctor advisory lock first.
--
-- BUG-17: the quota counted days the doctor was already off. Sat-Mon casual
-- leave with Sunday a weekly off cost 3 days (approval rightly skips
-- Sunday), wrongly flagging over-quota and blocking auto-approve.

alter table public.leave_request_dates
  add column counts_toward_quota boolean not null default true;

comment on column public.leave_request_dates.counts_toward_quota is
  'False for a date the doctor was already off when the leave was filed (BUG-17). Such days cost no leave and are left out of days_count and the quota.';

-- Is the doctor already off that day? The roster decides when it has a row
-- for the day; otherwise the active template's day for that week of the
-- rotation (BUG-11's app.template_week_index). No information = working.
create or replace function app.leave_day_is_off(p_doctor_id uuid, p_date date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.shifts s where s.doctor_id = p_doctor_id and s.shift_date = p_date and s.day_type = 'working')
      then false
    when exists (select 1 from public.shifts s where s.doctor_id = p_doctor_id and s.shift_date = p_date and s.day_type in ('weekly_off', 'off_day'))
      then true
    else coalesce((
      select td.is_weekly_off
      from public.shift_templates t
      join public.shift_template_days td
        on td.template_id = t.id
       and td.day_of_week = extract(dow from p_date)::int
       and td.week_index = app.template_week_index(t.cycle_weeks, t.cycle_anchor, p_date)
      where t.doctor_id = p_doctor_id and t.is_active
      limit 1
    ), false)
  end;
$$;

comment on function app.leave_day_is_off(uuid, date) is
  'BUG-17: true when the doctor is already off on p_date (rostered weekly off/off day, or a template weekly off with nothing rostered).';

revoke all on function app.leave_day_is_off(uuid, date) from public, anon;
grant execute on function app.leave_day_is_off(uuid, date) to authenticated, service_role;

-- apply_leave: copied from 20261117174958_backlog_schedule_people.sql (the
-- latest definition; production matches apart from comments, checked 11 Dec
-- 2026).
create or replace function public.apply_leave(p_doctor_id uuid, p_leave_type text, p_dates date[], p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity uuid := app.current_entity_id();
  v_doc public.doctors;
  v_type public.leave_types;
  v_today date;
  v_dates date[];
  v_counted date[];
  v_over boolean := false;
  v_id uuid;
  m record;
begin
  if v_entity is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  select * into v_doc from public.doctors where id = p_doctor_id and entity_id = v_entity and is_active;
  if v_doc.id is null then
    raise exception 'That doctor is not available.' using errcode = '22023';
  end if;
  if v_doc.id is distinct from app.current_doctor_id() and not app.can_manage_leave_for(v_doc.id) then
    raise exception 'You cannot file leave for this doctor.' using errcode = '42501';
  end if;

  -- BUG-16: serialise requests per doctor, so two submits of the same dates
  -- can't both pass the duplicate and quota checks below.
  perform pg_advisory_xact_lock(hashtextextended('leave:' || v_doc.id::text, 0));

  select * into v_type from public.leave_types where code = p_leave_type and is_active;
  if v_type.code is null then
    raise exception 'Choose a leave type.' using errcode = '22023';
  end if;

  select array_agg(distinct x order by x) into v_dates from unnest(p_dates) x where x is not null;
  if v_dates is null or array_length(v_dates, 1) = 0 then
    raise exception 'Choose at least one date.' using errcode = '22023';
  end if;
  if array_length(v_dates, 1) > 31 then
    raise exception 'A request can cover at most 31 days.' using errcode = '22023';
  end if;

  select (now() at time zone e.timezone)::date into v_today from public.entities e where e.id = v_entity;
  if not v_type.allows_retroactive and v_dates[1] < v_today + v_type.min_notice_days then
    raise exception '% must be filed at least % days ahead: the earliest date allowed is %.',
      v_type.name, v_type.min_notice_days, to_char(v_today + v_type.min_notice_days, 'DD Mon YYYY')
      using errcode = '22023';
  end if;

  if exists (
    select 1 from public.leave_request_dates ld
    join public.leave_requests lr on lr.id = ld.request_id
    where ld.doctor_id = v_doc.id and ld.leave_date = any (v_dates) and lr.status in ('pending', 'approved')
  ) then
    raise exception 'Some of these dates are already in another leave request.' using errcode = '23505';
  end if;

  -- BUG-17: days the doctor is already off (a weekly off or off day on the
  -- roster, or a weekly off in the template where nothing is rostered yet)
  -- cost no leave. They stay in the request so the UI shows the whole
  -- range, but don't count towards days_count or the quota.
  select coalesce(array_agg(x order by x), '{}') into v_counted
  from unnest(v_dates) x
  where not app.leave_day_is_off(v_doc.id, x);
  if cardinality(v_counted) = 0 then
    raise exception 'The doctor is already off on every chosen date.' using errcode = '22023';
  end if;

  -- Quota: total casual days per allowance period (the doctor's
  -- casual_leave_period: calendar month, quarter, half-year or year), pending
  -- and approved alike.
  if v_type.has_quota then
    for m in
      select app.leave_period_start(x, v_doc.casual_leave_period) as month, count(*) as days
      from unnest(v_counted) x group by 1
    loop
      if m.days + (
        select count(*) from public.leave_request_dates ld
        join public.leave_requests lr on lr.id = ld.request_id
        where ld.doctor_id = v_doc.id and lr.leave_type_code = v_type.code
          and lr.status in ('pending', 'approved')
          and ld.counts_toward_quota
          and ld.leave_date >= m.month and ld.leave_date < app.leave_period_end(m.month, v_doc.casual_leave_period)
      ) > v_doc.casual_leave_quota then
        v_over := true;
      end if;
    end loop;
  end if;

  insert into public.leave_requests (entity_id, doctor_id, leave_type_code, reason, days_count, is_over_quota)
  values (v_entity, v_doc.id, v_type.code, nullif(btrim(p_reason), ''), cardinality(v_counted), v_over)
  returning id into v_id;

  insert into public.leave_request_dates (entity_id, request_id, doctor_id, leave_date, counts_toward_quota)
  select v_entity, v_id, v_doc.id, x, x = any (v_counted) from unnest(v_dates) x;

  -- Spec section 2: per-doctor auto-approve, never for an over-quota request.
  if v_doc.leave_auto_approve and not v_over then
    perform app.apply_leave_decision(v_id, true, null, true);
  end if;

  return v_id;
end;
$$;

