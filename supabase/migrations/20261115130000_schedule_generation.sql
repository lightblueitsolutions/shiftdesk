-- Roster generation and week copying.
--
-- Both run as the caller (SECURITY INVOKER), so Row Level Security decides
-- what they may read and write exactly as it does for the app's own queries:
-- a user without schedule.manage inserts nothing, and nobody reaches another
-- tenant's doctors. They exist as functions so that a month of shifts is one
-- statement, all-or-nothing, rather than hundreds of round trips.
--
-- Days of the week follow Postgres: 0 = Sunday … 6 = Saturday.

create or replace function public.generate_shifts(p_from date, p_to date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created integer;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'Choose a range of at most two months.' using errcode = '22023';
  end if;

  -- A day that already has any shift for the doctor is left alone, so
  -- regenerating never overwrites an override, a one-off or a published day.
  insert into public.shifts (
    entity_id, doctor_id, branch_id, shift_date, start_time, end_time,
    day_type, source, publish_status, template_day_id, created_by_user_id
  )
  select
    d.entity_id, d.id, td.branch_id, g.day::date, td.start_time, td.end_time,
    case when td.is_weekly_off then 'weekly_off'::public.day_type else 'working'::public.day_type end,
    'template', 'draft', td.id, app.current_user_id()
  from public.doctors d
  join public.shift_templates t on t.doctor_id = d.id and t.is_active
  cross join generate_series(p_from, p_to, interval '1 day') as g(day)
  join public.shift_template_days td
    on td.template_id = t.id and td.day_of_week = extract(dow from g.day)::int
  where d.is_active
    and d.entity_id = app.current_entity_id()
    and not exists (
      select 1 from public.shifts s where s.doctor_id = d.id and s.shift_date = g.day::date
    );

  get diagnostics created = row_count;
  return created;
end;
$$;

create or replace function public.copy_week(p_source_monday date, p_target_monday date)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  created integer;
  shift_by integer := p_target_monday - p_source_monday;
begin
  if p_source_monday is null or p_target_monday is null or shift_by = 0 or shift_by % 7 <> 0 then
    raise exception 'Copy from one week to a different week.' using errcode = '22023';
  end if;

  insert into public.shifts (
    entity_id, doctor_id, branch_id, shift_date, start_time, end_time,
    day_type, source, publish_status, note, created_by_user_id
  )
  select
    s.entity_id, s.doctor_id, s.branch_id, s.shift_date + shift_by, s.start_time, s.end_time,
    s.day_type, 'one_off', 'draft', s.note, app.current_user_id()
  from public.shifts s
  join public.doctors d on d.id = s.doctor_id and d.is_active
  where s.entity_id = app.current_entity_id()
    and s.shift_date between p_source_monday and p_source_monday + 6
    -- Leave is not copied: it belongs to the week it was taken in.
    and s.day_type <> 'leave'
    and not exists (
      select 1 from public.shifts t
      where t.doctor_id = s.doctor_id and t.shift_date = s.shift_date + shift_by
    );

  get diagnostics created = row_count;
  return created;
end;
$$;

revoke all on function public.generate_shifts(date, date) from public, anon;
revoke all on function public.copy_week(date, date) from public, anon;
grant execute on function public.generate_shifts(date, date) to authenticated;
grant execute on function public.copy_week(date, date) to authenticated;
