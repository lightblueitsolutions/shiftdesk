-- ShiftDesk — Shift templates and the generated roster
--
-- Spec §6. Each doctor has one weekly template; the monthly roster is
-- generated from it into `shifts`, which is then the single source of truth for
-- what a doctor is actually expected to work on a given date.
--
-- Two decisions worth stating:
--
-- 1. Non-working days get a roster row too, with day_type 'weekly_off',
--    'off_day' or 'leave'. Spec §6 requires Weekly Off and Off Day to be
--    reported separately, and spec §11 requires an approved leave date to be
--    marked off. Materialising them turns every one of those reports into a
--    direct query instead of a calendar reconstruction in application code.
--
-- 2. Spec §6 (v1.5) requires overlap detection across every branch a doctor
--    works at, applied to template application, overrides, one-off shifts,
--    swaps and offer claims alike. That is expressed here as an exclusion
--    constraint rather than a check in each of those five code paths, so no
--    future path can bypass it.

-- ---------------------------------------------------------------------------
-- Templates
-- ---------------------------------------------------------------------------

create table shift_templates (
  id              uuid primary key default gen_random_uuid(),
  entity_id       uuid not null,
  doctor_id       uuid not null,

  -- Spec §6: V1 generates 'weekly' only. The other values exist so that adding
  -- rotating or monthly recurrence later is application work, not a migration
  -- against live roster data.
  recurrence_type recurrence_type not null default 'weekly',

  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  -- Spec §6: "One template per doctor".
  constraint shift_templates_one_per_doctor unique (doctor_id),
  constraint shift_templates_id_entity_unique unique (entity_id, id),
  constraint shift_templates_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade
);

comment on table shift_templates is
  'One recurring shift pattern per doctor (spec §6). Editing it changes all future generated schedules; it never rewrites history.';

create trigger set_updated_at before update on shift_templates
  for each row execute function extensions.moddatetime (updated_at);

create index shift_templates_entity_id_idx on shift_templates (entity_id);


-- ---------------------------------------------------------------------------
-- Template days
-- ---------------------------------------------------------------------------
-- One row per day of the week. Each working day carries its own start and end
-- time, and its own branch: a doctor working several branches can be at a
-- different one on different days.

create table shift_template_days (
  id             uuid primary key default gen_random_uuid(),
  entity_id      uuid not null,
  template_id    uuid not null,

  -- 0 = Sunday, matching Postgres `extract(dow from date)`.
  day_of_week    smallint not null,

  -- Null on a weekly off day.
  branch_id      uuid,
  start_time     time,
  end_time       time,

  -- Spec §6: the recurring non-working day baked into the template. Distinct
  -- from an Off Day, which is any other unscheduled date.
  is_weekly_off  boolean not null default false,

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint shift_template_days_day_range
    check (day_of_week between 0 and 6),
  constraint shift_template_days_unique_day unique (template_id, day_of_week),
  constraint shift_template_days_id_entity_unique unique (entity_id, id),

  -- A weekly off day has no times or branch; a working day must have both.
  constraint shift_template_days_shape
    check (
      (is_weekly_off
         and branch_id is null and start_time is null and end_time is null)
      or
      (not is_weekly_off
         and branch_id is not null and start_time is not null and end_time is not null)
    ),

  constraint shift_template_days_template_fkey
    foreign key (entity_id, template_id) references shift_templates (entity_id, id) on delete cascade,
  constraint shift_template_days_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete restrict
);

comment on table shift_template_days is
  'Per-day times for a doctor''s weekly template (spec §6). Different times and branches per day are supported.';
comment on column shift_template_days.end_time is
  'An end_time at or before start_time means the shift crosses midnight; the generator adds a day when materialising it.';

create trigger set_updated_at before update on shift_template_days
  for each row execute function extensions.moddatetime (updated_at);

create index shift_template_days_entity_id_idx on shift_template_days (entity_id);
create index shift_template_days_template_id_idx on shift_template_days (template_id);


-- ---------------------------------------------------------------------------
-- The roster
-- ---------------------------------------------------------------------------

create table shifts (
  id                uuid primary key default gen_random_uuid(),
  entity_id         uuid not null,
  doctor_id         uuid not null,

  -- Null only on a non-working row, which belongs to no branch.
  branch_id         uuid,

  shift_date        date not null,
  start_time        time,
  end_time          time,

  day_type          day_type not null default 'working',

  -- Spec §6: where this row came from, so regenerating from the template knows
  -- which rows it may overwrite and which are deliberate manual changes.
  source            shift_source not null default 'template',

  -- Spec §6 (v1.5): drafts are invisible to doctors until published. Enforced
  -- in the RLS policy below, not merely hidden in the UI.
  publish_status    publish_status not null default 'draft',
  published_at      timestamptz,

  -- Spec §6 (v1.5): free-text note on an individual shift.
  note              text,

  -- Provenance back to the template day this was generated from, if any.
  template_day_id   uuid,

  created_by_user_id uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  -- Materialised shift bounds, used by the overlap constraint below. Stored
  -- rather than computed per query, and generated so they can never disagree
  -- with the times they derive from. A shift whose end_time is at or before
  -- its start_time crosses midnight and runs into the next day.
  starts_at timestamp generated always as (shift_date + start_time) stored,
  ends_at   timestamp generated always as (
    shift_date + end_time
    + case when end_time <= start_time then interval '1 day' else interval '0 day' end
  ) stored,

  constraint shifts_id_entity_unique unique (entity_id, id),

  -- A working row needs a branch and times; a non-working row has neither.
  constraint shifts_shape
    check (
      (day_type = 'working'
         and branch_id is not null and start_time is not null and end_time is not null)
      or
      (day_type <> 'working'
         and start_time is null and end_time is null)
    ),

  constraint shifts_published_at_present
    check ((publish_status = 'published') = (published_at is not null)),

  constraint shifts_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint shifts_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete restrict,
  constraint shifts_template_day_fkey
    foreign key (entity_id, template_day_id) references shift_template_days (entity_id, id) on delete set null,
  constraint shifts_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null,

  -- Spec §6 (v1.5): a doctor cannot hold two overlapping shifts, checked across
  -- every branch rather than only the one being edited. Applies to every write
  -- path by construction.
  constraint shifts_no_doctor_overlap
    exclude using gist (
      doctor_id with =,
      tsrange(starts_at, ends_at) with &&
    ) where (day_type = 'working')
);

comment on table shifts is
  'The generated roster (spec §6). One row per doctor per scheduled day, including non-working days so Weekly Off, Off Day and Leave are reportable directly.';
comment on column shifts.source is
  'Distinguishes a template-generated row from a manual override, one-off shift, or a row created by an approved swap or offer claim.';
comment on constraint shifts_no_doctor_overlap on shifts is
  'Spec §6 (v1.5) cross-branch conflict detection, enforced in the database so no write path can bypass it.';

create trigger set_updated_at before update on shifts
  for each row execute function extensions.moddatetime (updated_at);

-- At most one non-working row per doctor per date. Working rows are governed by
-- the overlap constraint instead, which still permits a legitimate split day
-- (a morning and an evening shift that do not overlap).
create unique index shifts_one_non_working_row_per_day
  on shifts (doctor_id, shift_date)
  where day_type <> 'working';

create index shifts_entity_id_idx on shifts (entity_id);
-- The schedule calendar's main query: one branch, one month.
create index shifts_branch_date_idx on shifts (branch_id, shift_date);
-- The Doctor Portal's main query: one doctor, forward from today.
create index shifts_doctor_date_idx on shifts (doctor_id, shift_date);
create index shifts_template_day_id_idx on shifts (template_day_id);


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table shift_templates     enable row level security;
alter table shift_template_days enable row level security;
alter table shifts              enable row level security;

-- A doctor may read their own template; staff need schedule.view and the
-- doctor must be at one of their branches.
create policy shift_templates_select on shift_templates
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('schedule.view'))
            and (select app.doctor_in_user_branches(doctor_id)))
      )
    )
  );

create policy shift_templates_write on shift_templates
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('schedule.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('schedule.manage')))
  );

create policy shift_template_days_select on shift_template_days
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or (select app.has_permission('schedule.view'))
        or exists (
          select 1 from shift_templates st
          where st.id = shift_template_days.template_id
            and st.doctor_id = (select app.current_doctor_id())
        )
      )
    )
  );

create policy shift_template_days_write on shift_template_days
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('schedule.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('schedule.manage')))
  );

-- Spec §6 (v1.5): a doctor sees their own schedule only once it is published.
-- Draft invisibility is a database guarantee here, not a UI convention.
create policy shifts_select on shifts
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (doctor_id = (select app.current_doctor_id())
         and publish_status = 'published')
        or (select app.is_entity_admin())
        or ((select app.has_permission('schedule.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
        -- Non-working rows carry no branch, so branch scoping cannot apply;
        -- they are visible to staff who can see the doctor.
        or ((select app.has_permission('schedule.view'))
            and branch_id is null
            and (select app.doctor_in_user_branches(doctor_id)))
      )
    )
  );

create policy shifts_write on shifts
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('schedule.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('schedule.manage')))
  );
