-- BUG-11 (audit 11 Dec 2026): withdrawing approved leave restored the wrong
-- day for doctors on a rotating (two-week) template. withdraw_leave joined
-- shift_template_days on day_of_week alone, so both weeks' rows matched and
-- Postgres picked either: a week-1 weekly-off could come back as working.
--
-- The week-of-cycle expression lived only inside generate_shifts. It moves
-- into app.template_week_index() so both use the same rule.

-- Which week of a template's cycle a date falls in. Weeks run Sunday to
-- Saturday; the anchor is a Sunday that starts week 0. Non-rotating
-- templates (cycle_weeks <= 1, or no anchor) are always week 0.
create or replace function app.template_week_index(p_cycle_weeks integer, p_cycle_anchor date, p_date date)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
           when p_cycle_weeks is null or p_cycle_weeks <= 1 or p_cycle_anchor is null then 0
           else ((((p_date - extract(dow from p_date)::int) - p_cycle_anchor) / 7) % p_cycle_weeks + p_cycle_weeks) % p_cycle_weeks
         end;
$$;

comment on function app.template_week_index(integer, date, date) is
  'BUG-11: the week of a rotating template''s cycle that p_date falls in (0-based). Shared by generate_shifts and withdraw_leave.';

revoke all on function app.template_week_index(integer, date, date) from public, anon;
grant execute on function app.template_week_index(integer, date, date) to authenticated, service_role;

-- generate_shifts: copied from 20261211095000_branch_scoped_writes.sql; only
-- the week_index line changes (same expression, now shared).
create or replace function public.generate_shifts(p_from date, p_to date)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  created integer;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 62 then
    raise exception 'Choose a range of at most two months.' using errcode = '22023';
  end if;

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
   and td.week_index = app.template_week_index(t.cycle_weeks, t.cycle_anchor, g.day::date)
  where d.is_active
    and d.entity_id = app.current_entity_id()
    -- BUG-08: only rows the caller may write.
    and app.can_write_shift_scope(td.branch_id, d.id)
    and not exists (
      select 1 from public.shifts s where s.doctor_id = d.id and s.shift_date = g.day::date
    );

  get diagnostics created = row_count;
  return created;
end;
$$;

-- withdraw_leave: copied from 20261115160000_leave_workflow.sql (the only
-- definition; production matches apart from comments, checked 11 Dec 2026).
create or replace function public.withdraw_leave(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.leave_requests;
begin
  select * into r from public.leave_requests
  where id = p_request_id and entity_id = app.current_entity_id() for update;
  if r.id is null then
    raise exception 'That request no longer exists.' using errcode = '22023';
  end if;
  if r.doctor_id is distinct from app.current_doctor_id() and not app.can_manage_leave_for(r.doctor_id) then
    raise exception 'You cannot withdraw this request.' using errcode = '42501';
  end if;
  if r.status not in ('pending', 'approved') then
    raise exception 'Only a pending or approved request can be withdrawn.' using errcode = '22023';
  end if;

  if r.status = 'approved' then
    -- Back to the weekly template's day; an off day where there is none.
    update public.shifts s
    set day_type = case
          when td.id is null then 'off_day'::public.day_type
          when td.is_weekly_off then 'weekly_off'::public.day_type
          else 'working'::public.day_type end,
        branch_id = coalesce(td.branch_id, s.branch_id),
        start_time = case when td.is_weekly_off then null else td.start_time end,
        end_time = case when td.is_weekly_off then null else td.end_time end,
        template_day_id = td.id,
        publish_status = 'draft', published_at = null,
        note = 'Leave withdrawn'
    from public.leave_request_dates ld
    left join public.shift_templates t on t.doctor_id = r.doctor_id and t.is_active
    -- BUG-11: the template day for this date's week of the rotation, not
    -- any row that shares the weekday.
    left join public.shift_template_days td
      on td.template_id = t.id
     and td.day_of_week = extract(dow from ld.leave_date)::int
     and td.week_index = app.template_week_index(t.cycle_weeks, t.cycle_anchor, ld.leave_date)
    where ld.request_id = r.id and s.id = ld.shift_id and s.day_type = 'leave';
  end if;

  update public.leave_requests set status = 'withdrawn', withdrawn_at = now() where id = r.id;
end;
$$;
