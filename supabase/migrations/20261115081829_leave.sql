-- ShiftDesk — Leave Management
--
-- Spec §11. Casual and Emergency Leave replace the old standalone "LOP" type.
-- Both are unpaid: every doctor is on professional fee with no earned-leave
-- entitlement, so leave reduces paid hours and carries no penalty beyond the
-- lost income.
--
-- The request/dates split is what makes spec §11's three filing shapes — a
-- single date, several individual dates, or a continuous range — one mechanism
-- rather than three. Quota is counted in total days availed per month, not in
-- number of applications, so the day rows are also what the quota check reads.

create table leave_requests (
  id               uuid primary key default gen_random_uuid(),
  entity_id        uuid not null,
  doctor_id        uuid not null,

  leave_type_code  text not null references leave_types (code),

  reason           text,

  status           request_status not null default 'pending',

  -- Spec §11: total days in this request. Stored because it is the figure the
  -- monthly quota is measured against, and it must not change if a day row is
  -- later touched.
  days_count       integer not null,

  -- Spec §11: a doctor who proceeds past the over-quota warning has the
  -- request red-flagged in the Approver's queue, and it bypasses that doctor's
  -- auto-approve toggle regardless of how the toggle is set.
  is_over_quota    boolean not null default false,

  -- Spec §2: auto-approve is a per-doctor setting. Recorded per request so the
  -- audit trail shows whether a human actually decided this one.
  auto_approved    boolean not null default false,

  approver_user_id uuid,
  decided_at       timestamptz,
  decision_note    text,
  withdrawn_at     timestamptz,

  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint leave_requests_id_entity_unique unique (entity_id, id),
  constraint leave_requests_days_count_positive check (days_count > 0),

  constraint leave_requests_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint leave_requests_approver_fkey
    foreign key (entity_id, approver_user_id) references users (entity_id, id) on delete set null
);

comment on table leave_requests is
  'A Casual or Emergency Leave request (spec §11). Both types are unpaid; approved dates reduce paid hours in the fee calculation.';
comment on column leave_requests.is_over_quota is
  'Spec §11. An over-quota Casual Leave request always needs explicit Approver sign-off, whatever the doctor''s auto-approve setting.';

create trigger set_updated_at before update on leave_requests
  for each row execute function extensions.moddatetime (updated_at);

create index leave_requests_entity_id_idx on leave_requests (entity_id);
create index leave_requests_doctor_idx on leave_requests (doctor_id, status);
-- The Approver's queue, with over-quota exceptions surfaced first.
create index leave_requests_pending_idx on leave_requests (entity_id, is_over_quota desc, created_at)
  where status = 'pending';


-- ---------------------------------------------------------------------------
-- Leave dates
-- ---------------------------------------------------------------------------
-- One row per calendar date in the request. `shift_id` records which roster row
-- the approval marked off, so the effect is traceable and reversible if the
-- request is later rejected or withdrawn.

create table leave_request_dates (
  entity_id  uuid not null,
  request_id uuid not null,
  -- Denormalised from the parent by the trigger below, so RLS and the monthly
  -- quota query can both filter by doctor without joining to leave_requests.
  doctor_id  uuid not null,

  leave_date date not null,

  -- The roster row this date affected, once approved.
  shift_id   uuid,

  created_at timestamptz not null default now(),

  primary key (request_id, leave_date),

  constraint leave_request_dates_request_fkey
    foreign key (entity_id, request_id) references leave_requests (entity_id, id) on delete cascade,
  constraint leave_request_dates_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint leave_request_dates_shift_fkey
    foreign key (entity_id, shift_id) references shifts (entity_id, id) on delete set null
);

comment on table leave_request_dates is
  'The individual dates covered by a leave request (spec §11). Makes a single date, several dates and a continuous range one mechanism.';

create index leave_request_dates_entity_id_idx on leave_request_dates (entity_id);
-- Drives the monthly quota check and the Time-Off Summary report.
create index leave_request_dates_doctor_date_idx on leave_request_dates (doctor_id, leave_date);
create index leave_request_dates_shift_id_idx on leave_request_dates (shift_id);


create or replace function app.stamp_leave_date_doctor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select lr.entity_id, lr.doctor_id
  into new.entity_id, new.doctor_id
  from public.leave_requests lr
  where lr.id = new.request_id;

  if new.doctor_id is null then
    raise exception 'Leave date references a request that does not exist'
      using errcode = 'foreign_key_violation';
  end if;

  return new;
end;
$$;

comment on function app.stamp_leave_date_doctor() is
  'Derives leave_request_dates.entity_id and doctor_id from the parent request so the denormalised copies cannot drift.';

create trigger stamp_leave_date_doctor
  before insert or update of request_id on leave_request_dates
  for each row execute function app.stamp_leave_date_doctor();


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table leave_requests      enable row level security;
alter table leave_request_dates enable row level security;

create policy leave_requests_select on leave_requests
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('leave.view'))
            and (select app.doctor_in_user_branches(doctor_id)))
      )
    )
  );

-- Spec §10: the doctor submits their own leave request from the portal. Staff
-- with leave.approve can also file one on a doctor's behalf.
create policy leave_requests_insert on leave_requests
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('leave.approve'))
    )
  );

create policy leave_requests_update on leave_requests
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.is_approver())
      or (select app.has_permission('leave.approve'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));

create policy leave_requests_delete on leave_requests
  for delete to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (select app.has_permission('leave.approve'))
  );


create policy leave_request_dates_select on leave_request_dates
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('leave.view'))
            and (select app.doctor_in_user_branches(doctor_id)))
      )
    )
  );

create policy leave_request_dates_write on leave_request_dates
  for all to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.is_approver())
      or (select app.has_permission('leave.approve'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));
