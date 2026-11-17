-- Rotating (two-week) shift templates. A template may now cycle through
-- several weeks: each week of the cycle has its own row per weekday
-- (week_index 0, 1, …), and cycle_anchor names the Sunday that starts week 1.
-- Roster generation picks the row for the week a date falls in.

alter table shift_templates
  add column cycle_weeks smallint not null default 1,
  add column cycle_anchor date,
  add constraint shift_templates_cycle_weeks_range check (cycle_weeks between 1 and 4),
  add constraint shift_templates_cycle_anchor_sunday
    check (cycle_anchor is null or extract(dow from cycle_anchor) = 0),
  add constraint shift_templates_cycle_needs_anchor check (cycle_weeks = 1 or cycle_anchor is not null);

alter table shift_template_days
  add column week_index smallint not null default 0,
  add constraint shift_template_days_week_index_range check (week_index between 0 and 3),
  drop constraint shift_template_days_unique_day,
  add constraint shift_template_days_unique_day unique (template_id, week_index, day_of_week);

-- The preset carries the same cycle: week 2's off days (null = not rotating)
-- and the Sunday its week 1 starts on.
alter table shift_presets
  add column week2_off_days smallint[],
  add column cycle_anchor date,
  add constraint shift_presets_week2_needs_anchor check (week2_off_days is null or cycle_anchor is not null),
  add constraint shift_presets_cycle_anchor_sunday
    check (cycle_anchor is null or extract(dow from cycle_anchor) = 0);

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
    on td.template_id = t.id
   and td.day_of_week = extract(dow from g.day)::int
   -- Which week of the cycle this date's Sunday-to-Saturday week is.
   and td.week_index = case
         when t.cycle_weeks <= 1 or t.cycle_anchor is null then 0
         else (((((g.day::date - extract(dow from g.day)::int) - t.cycle_anchor) / 7) % t.cycle_weeks) + t.cycle_weeks) % t.cycle_weeks
       end
  where d.is_active
    and d.entity_id = app.current_entity_id()
    and not exists (
      select 1 from public.shifts s where s.doctor_id = d.id and s.shift_date = g.day::date
    );

  get diagnostics created = row_count;
  return created;
end;
$$;
