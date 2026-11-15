-- ShiftDesk — Attendance
--
-- Spec §8. The central rule is that every entry keeps two timestamp pairs:
-- the actual check-in/out exactly as captured, never touched by the round-off
-- engine and kept for audit, and the effective check-in/out the engine
-- produces. All pay comes from effective hours — not scheduled, not actual.
--
-- The scheduled anchor is snapshotted onto each row as well. Round-off is
-- anchored to the doctor's scheduled shift time for that day (spec §8), so if
-- the roster is later edited the stored effective times would otherwise stop
-- being reproducible from the data.
--
-- Every attendance row attaches to a roster row. That holds even for the two
-- cases where no shift was scheduled in advance: spec §8's no-schedule self
-- check-in infers a shift, and an On-Call doctor's manually recorded duty
-- (spec §5) is entered as a backfill shift. Both create the `shifts` row first,
-- so attendance never floats free of the roster.

create table attendance_records (
  id                     uuid primary key default gen_random_uuid(),
  entity_id              uuid not null,
  doctor_id              uuid not null,
  shift_id               uuid not null,

  -- Both copied from the shift by the trigger below, never by the caller.
  -- Denormalised so RLS can scope by branch and reports can filter by period
  -- without joining through to shifts on every query.
  branch_id              uuid not null,
  work_date              date not null,

  -- The scheduled anchor in force when round-off ran, snapshotted so the
  -- effective times stay reproducible if the roster is edited afterwards.
  scheduled_in_at        timestamptz,
  scheduled_out_at       timestamptz,

  -- Spec §8: raw timestamps, never altered by the round-off engine.
  actual_in_at           timestamptz,
  actual_out_at          timestamptz,

  -- Spec §8: after round-off. Pay is (effective out − effective in) × rate.
  effective_in_at        timestamptz,
  effective_out_at       timestamptz,

  -- Spec §8: which mode actually captured this entry. Recorded per entry
  -- rather than read from the doctor, because the doctor's mode can be changed
  -- later and historic rows must still say how they were captured.
  checkin_mode_used      checkin_mode not null,
  -- Set for counter check-in: the staff member who recorded it.
  recorded_by_user_id    uuid,

  -- Spec §8: GPS is captured on both modes. For self check-in it is enforced
  -- against the geofence; for counter check-in it is metadata only and never
  -- blocks the entry.
  in_latitude            numeric(10, 7),
  in_longitude           numeric(10, 7),
  in_accuracy_metres     numeric(8, 2),
  out_latitude           numeric(10, 7),
  out_longitude          numeric(10, 7),
  out_accuracy_metres    numeric(8, 2),
  in_within_geofence     boolean,
  in_checkin_location_id uuid,

  -- Spec §8: minutes late against the scheduled start, and how the late was
  -- treated. 'within_grace' never consumes waiver quota; 'waived' does, and
  -- still counts as a late instance in the reports.
  late_minutes           integer,
  late_treatment         late_treatment not null default 'not_late',

  -- Spec §9 (v1.5): reported as separate Regular and OT lines, not just a
  -- combined total, so they are stored split rather than derived at report time.
  regular_minutes        integer,
  ot_minutes             integer,

  status                 attendance_status not null default 'scheduled',

  -- Spec §8: true when this row came from a check-in on a day with no shift
  -- assigned, and the shift was inferred from the check-in time.
  was_schedule_inferred  boolean not null default false,

  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  constraint attendance_records_id_entity_unique unique (entity_id, id),
  -- One attendance row per roster row.
  constraint attendance_records_one_per_shift unique (shift_id),

  constraint attendance_records_late_minutes_non_negative
    check (late_minutes is null or late_minutes >= 0),
  constraint attendance_records_regular_minutes_non_negative
    check (regular_minutes is null or regular_minutes >= 0),
  constraint attendance_records_ot_minutes_non_negative
    check (ot_minutes is null or ot_minutes >= 0),
  constraint attendance_records_actual_order
    check (actual_out_at is null or actual_in_at is null or actual_out_at >= actual_in_at),
  constraint attendance_records_effective_order
    check (effective_out_at is null or effective_in_at is null
           or effective_out_at >= effective_in_at),
  constraint attendance_records_in_latitude_range
    check (in_latitude is null or (in_latitude >= -90 and in_latitude <= 90)),
  constraint attendance_records_in_longitude_range
    check (in_longitude is null or (in_longitude >= -180 and in_longitude <= 180)),
  constraint attendance_records_out_latitude_range
    check (out_latitude is null or (out_latitude >= -90 and out_latitude <= 90)),
  constraint attendance_records_out_longitude_range
    check (out_longitude is null or (out_longitude >= -180 and out_longitude <= 180)),

  constraint attendance_records_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint attendance_records_shift_fkey
    foreign key (entity_id, shift_id) references shifts (entity_id, id) on delete cascade,
  constraint attendance_records_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete restrict,
  constraint attendance_records_recorded_by_fkey
    foreign key (entity_id, recorded_by_user_id) references users (entity_id, id) on delete set null,
  constraint attendance_records_checkin_location_fkey
    foreign key (in_checkin_location_id) references branch_checkin_locations (id) on delete set null
);

comment on table attendance_records is
  'One attendance entry per roster row (spec §8). Keeps actual and effective timestamps separately; pay is always computed from effective.';
comment on column attendance_records.actual_in_at is
  'Raw captured timestamp. Never modified by the round-off engine — kept for audit (spec §8).';
comment on column attendance_records.effective_in_at is
  'Post-round-off timestamp. All pay derives from the effective pair, not from scheduled or actual hours.';
comment on column attendance_records.in_within_geofence is
  'Spec §8. Enforced for self check-in, which is blocked outside the radius. Recorded but never enforced for counter check-in.';

create trigger set_updated_at before update on attendance_records
  for each row execute function extensions.moddatetime (updated_at);


-- ---------------------------------------------------------------------------
-- Keep the denormalised branch and date honest
-- ---------------------------------------------------------------------------
-- branch_id and work_date are copies of values that belong to the shift. The
-- trigger overwrites whatever the caller supplied, so the copies cannot drift
-- from their source even if a future code path forgets to set them.

create or replace function app.stamp_attendance_from_shift()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  shift_row public.shifts;
begin
  select * into shift_row
  from public.shifts
  where id = new.shift_id;

  if not found then
    raise exception 'Attendance references a shift that does not exist'
      using errcode = 'foreign_key_violation';
  end if;

  new.entity_id  := shift_row.entity_id;
  new.doctor_id  := shift_row.doctor_id;
  new.work_date  := shift_row.shift_date;

  -- A non-working roster row carries no branch, so fall back to the doctor's
  -- Home Branch; attendance against such a row only arises from an inferred
  -- or backfill shift, which always has one.
  new.branch_id := coalesce(
    shift_row.branch_id,
    (select d.home_branch_id from public.doctors d where d.id = shift_row.doctor_id)
  );

  if new.branch_id is null then
    raise exception 'Cannot record attendance against a shift with no branch'
      using errcode = 'not_null_violation';
  end if;

  return new;
end;
$$;

comment on function app.stamp_attendance_from_shift() is
  'Derives attendance_records.entity_id, doctor_id, branch_id and work_date from the referenced shift, so the denormalised copies can never drift.';

create trigger stamp_attendance_from_shift
  before insert or update of shift_id on attendance_records
  for each row execute function app.stamp_attendance_from_shift();


create index attendance_records_entity_id_idx on attendance_records (entity_id);
-- The timesheet grid: one branch, one period.
create index attendance_records_branch_date_idx on attendance_records (branch_id, work_date);
-- Fee calculation and the doctor's own history: one doctor, one period.
create index attendance_records_doctor_date_idx on attendance_records (doctor_id, work_date);
-- Drives the late-waiver tally and the late check-in alert.
create index attendance_records_late_idx on attendance_records (doctor_id, work_date)
  where late_treatment in ('waived', 'deducted');


-- ---------------------------------------------------------------------------
-- Regularisation (spec §8)
-- ---------------------------------------------------------------------------
-- A missed check-in leaves the shift unpaid. The doctor submits the times they
-- actually worked plus a reason; on approval the shift is paid on those
-- submitted times. This is the one documented exception to "scheduled time is
-- the source of truth", so the submitted values are kept separately from the
-- attendance row they will be applied to.

create table regularisation_requests (
  id                   uuid primary key default gen_random_uuid(),
  entity_id            uuid not null,
  doctor_id            uuid not null,
  shift_id             uuid not null,
  -- Null when the doctor never checked in at all and no attendance row exists
  -- yet; approval creates one.
  attendance_record_id uuid,

  submitted_in_at      timestamptz not null,
  submitted_out_at     timestamptz not null,
  reason               text not null,

  -- 'withdrawn' is available here. Spec §18 leaves it open whether
  -- regularisations should be withdrawable like leave and swap requests are;
  -- the data model supports either answer without a migration.
  status               request_status not null default 'pending',

  approver_user_id     uuid,
  decided_at           timestamptz,
  decision_note        text,

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint regularisation_requests_times_ordered
    check (submitted_out_at >= submitted_in_at),

  constraint regularisation_requests_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint regularisation_requests_shift_fkey
    foreign key (entity_id, shift_id) references shifts (entity_id, id) on delete cascade,
  constraint regularisation_requests_attendance_fkey
    foreign key (entity_id, attendance_record_id)
    references attendance_records (entity_id, id) on delete set null,
  constraint regularisation_requests_approver_fkey
    foreign key (entity_id, approver_user_id) references users (entity_id, id) on delete set null
);

comment on table regularisation_requests is
  'Doctor-submitted times for a missed check-in (spec §8). On approval the shift is paid on these times, not the scheduled ones.';

create trigger set_updated_at before update on regularisation_requests
  for each row execute function extensions.moddatetime (updated_at);

-- Only one request may be open against a shift at a time.
create unique index regularisation_requests_one_pending_per_shift
  on regularisation_requests (shift_id)
  where status = 'pending';

create index regularisation_requests_entity_id_idx on regularisation_requests (entity_id);
create index regularisation_requests_doctor_idx on regularisation_requests (doctor_id, status);
create index regularisation_requests_pending_idx on regularisation_requests (entity_id, status)
  where status = 'pending';


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table attendance_records       enable row level security;
alter table regularisation_requests  enable row level security;

create policy attendance_records_select on attendance_records
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('timesheets.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );

-- A doctor may only record their own self check-in, and only as 'self'. Counter
-- check-in requires the timesheets.manage permission, which is what spec §8
-- gives the front office.
create policy attendance_records_insert on attendance_records
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and (
      (doctor_id = (select app.current_doctor_id())
       and checkin_mode_used = 'self')
      or (select app.has_permission('timesheets.manage'))
    )
  );

create policy attendance_records_update on attendance_records
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('timesheets.manage'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));

create policy attendance_records_delete on attendance_records
  for delete to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (select app.has_permission('timesheets.manage'))
  );


create policy regularisation_requests_select on regularisation_requests
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('timesheets.view'))
            and (select app.doctor_in_user_branches(doctor_id)))
      )
    )
  );

-- Spec §8: the doctor submits the regularisation themselves.
create policy regularisation_requests_insert on regularisation_requests
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('timesheets.manage'))
    )
  );

create policy regularisation_requests_update on regularisation_requests
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.is_approver())
      or (select app.has_permission('timesheets.manage'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));

create policy regularisation_requests_delete on regularisation_requests
  for delete to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (select app.has_permission('timesheets.manage'))
  );
