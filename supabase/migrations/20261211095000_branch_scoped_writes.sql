-- BUG-08 (audit 11 Dec 2026): roster, doctor and attendance writes ignored
-- branch scope and the publish permission.
--
-- shifts_write's WITH CHECK only tested entity_id + schedule.manage, so:
--   * a scheduler limited to Branch A could insert shifts for Branch B, or
--     move a shift's branch_id to B;
--   * a scheduler WITHOUT schedule.publish could insert an already-published
--     row or flip publish_status to 'published' over the REST API, skipping
--     both the publish step and the edit-published gate.
-- doctors_write, doctor_branches_write and the attendance write policies had
-- the same missing branch test.
--
-- Branch scope reuses the existing helpers (app.can_access_branch,
-- app.doctor_in_user_branches from 20261126120000). Entity admins pass
-- every scope test, as before. Policies are changed in place (ALTER POLICY).

-- ---------------------------------------------------------------------------
-- One scope test for a roster row
-- ---------------------------------------------------------------------------
-- A working shift belongs to its branch. An off/weekly-off/leave row has no
-- branch, so it belongs to whoever shares a branch with the doctor (the
-- shifts_select rule for those rows) or holds the doctor's home branch.
create or replace function app.can_write_shift_scope(p_branch_id uuid, p_doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select app.is_entity_admin())
      or case
           when p_branch_id is null then
             (select app.doctor_in_user_branches(p_doctor_id))
             or exists (
               select 1 from public.doctors d
               where d.id = p_doctor_id and d.home_branch_id is not null
                 and app.can_access_branch(d.home_branch_id)
             )
           else (select app.can_access_branch(p_branch_id))
         end;
$$;

comment on function app.can_write_shift_scope(uuid, uuid) is
  'BUG-08: may the caller write a roster row for this branch (or, for a branch-less off day, this doctor)?';

revoke all on function app.can_write_shift_scope(uuid, uuid) from public, anon;
grant execute on function app.can_write_shift_scope(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- shifts
-- ---------------------------------------------------------------------------
-- USING (the row as it is) keeps the edit-published gate from
-- 20261210150000_edit_published_shift_permission.sql and adds branch scope;
-- WITH CHECK (the row as it will be) adds branch scope and refuses a
-- published row from anyone who could neither publish nor edit published
-- shifts (an INSERT of an already-published row).

alter policy shifts_write on public.shifts
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (select app.has_permission('schedule.manage'))
      and app.can_write_shift_scope(branch_id, doctor_id)
      and (
        publish_status <> 'published'
        or (select app.has_permission('schedule.edit_published'))
        or (
          (select app.has_permission('schedule.edit_published_oncall'))
          and exists (select 1 from public.doctors d where d.id = shifts.doctor_id and d.category_code = 'on_call')
        )
      )
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (select app.has_permission('schedule.manage'))
      and app.can_write_shift_scope(branch_id, doctor_id)
      -- A published row may only be written by someone who could publish it
      -- or who may edit published shifts (the USING gate's own test). The
      -- trigger below covers the transition INTO published, which needs
      -- schedule.publish specifically.
      and (
        publish_status <> 'published'
        or (select app.has_permission('schedule.publish'))
        or (select app.has_permission('schedule.edit_published'))
        or (
          (select app.has_permission('schedule.edit_published_oncall'))
          and exists (select 1 from public.doctors d where d.id = shifts.doctor_id and d.category_code = 'on_call')
        )
      )
    )
  );

-- WITH CHECK can't see the old row, so a dedicated trigger refuses the
-- transition INTO published without schedule.publish. It only polices
-- direct client writes (current_user authenticated/anon): SECURITY DEFINER
-- workflows such as leave approval run as the function owner and publish
-- their own rows by design.
create or replace function app.guard_shift_publish()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.publish_status = 'published'
     and (tg_op = 'INSERT' or old.publish_status is distinct from 'published')
     and not (select app.has_permission('schedule.publish')) then
    raise exception 'Publishing shifts needs the publish permission.' using errcode = '42501';
  end if;
  return new;
end;
$$;

comment on function app.guard_shift_publish() is
  'BUG-08: only schedule.publish holders may make a shift published through the API.';

create trigger shift_publish_guard
  before insert or update on public.shifts
  for each row execute function app.guard_shift_publish();

-- ---------------------------------------------------------------------------
-- doctors and doctor_branches
-- ---------------------------------------------------------------------------
-- A doctor is in scope through any of their branches, or (while being
-- created, before doctor_branches rows exist) through their home branch or
-- having none yet.

alter policy doctors_write on public.doctors
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or ((select app.has_permission('doctors.manage_oncall')) and category_code = 'on_call')
      )
      and (
        (select app.is_entity_admin())
        or app.doctor_in_user_branches(id)
        or (home_branch_id is not null and app.can_access_branch(home_branch_id))
      )
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or ((select app.has_permission('doctors.manage_oncall')) and category_code = 'on_call')
      )
      and (
        (select app.is_entity_admin())
        or app.doctor_in_user_branches(id)
        -- An on-call doctor may be created with no home branch; its branch
        -- links, which are scoped, are added straight after.
        or home_branch_id is null
        or app.can_access_branch(home_branch_id)
      )
    )
  );

alter policy doctor_branches_write on public.doctor_branches
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or (
          (select app.has_permission('doctors.manage_oncall'))
          and exists (select 1 from public.doctors d where d.id = doctor_branches.doctor_id and d.category_code = 'on_call')
        )
      )
      and app.can_access_branch(branch_id)
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or (
          (select app.has_permission('doctors.manage_oncall'))
          and exists (select 1 from public.doctors d where d.id = doctor_branches.doctor_id and d.category_code = 'on_call')
        )
      )
      and app.can_access_branch(branch_id)
    )
  );

-- ---------------------------------------------------------------------------
-- attendance_records (the BUG-01 policies, plus branch scope)
-- ---------------------------------------------------------------------------
-- branch_id here is stamped from the shift before RLS checks the new row.

alter policy attendance_records_insert on public.attendance_records
  with check (
    entity_id = (select app.current_entity_id())
    and app.can_access_branch(branch_id)
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  );

alter policy attendance_records_update on public.attendance_records
  using (
    entity_id = (select app.current_entity_id())
    and app.can_access_branch(branch_id)
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  )
  with check (
    entity_id = (select app.current_entity_id())
    and app.can_access_branch(branch_id)
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.has_permission('timesheets.backdate'))
      or (select app.has_permission('timesheets.edit'))
    )
  );

-- ---------------------------------------------------------------------------
-- generate_shifts / copy_week only touch the caller's branches
-- ---------------------------------------------------------------------------
-- Both are SECURITY INVOKER, so with branch-scoped RLS a single
-- out-of-branch row would now fail the whole insert for a branch-limited
-- scheduler. They skip rows outside the caller's scope instead. Copied from
-- the latest definitions (20261117183445_rotating_shift_templates.sql and
-- 20261117174958_backlog_schedule_people.sql; production matches apart from
-- comments); only the scope line is new.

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
   -- Which week of the cycle this date's Sunday-to-Saturday week is.
   and td.week_index = case
         when t.cycle_weeks <= 1 or t.cycle_anchor is null then 0
         else (((((g.day::date - extract(dow from g.day)::int) - t.cycle_anchor) / 7) % t.cycle_weeks) + t.cycle_weeks) % t.cycle_weeks
       end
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

create or replace function public.copy_week(p_source_monday date, p_target_monday date)
returns integer
language plpgsql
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
    -- BUG-08: only rows the caller may write.
    and app.can_write_shift_scope(s.branch_id, s.doctor_id)
    and not exists (
      select 1 from public.shifts t
      where t.doctor_id = s.doctor_id and t.shift_date = s.shift_date + shift_by
    );

  get diagnostics created = row_count;
  return created;
end;
$$;
