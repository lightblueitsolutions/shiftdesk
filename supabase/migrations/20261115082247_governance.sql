-- ShiftDesk — Complaints & Reviews, Activity Log, Push subscriptions
--
-- Three unrelated tables grouped because each is an append-mostly record that
-- exists to make the system accountable rather than to drive a workflow.
--
-- Spec §12 and §4 both require immutability, and both get it from triggers
-- rather than from a convention. An audit trail a privileged user can quietly
-- rewrite is not an audit trail, and spec §12 says complaints and reviews are
-- immutable once submitted "consistent with the Activity Log's audit
-- philosophy". Only the visibility toggle on feedback is mutable, and only by
-- the doctor's Reporting Manager.

-- ---------------------------------------------------------------------------
-- Reporting Manager check
-- ---------------------------------------------------------------------------

create or replace function app.is_reporting_manager_for(doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.doctors d
    join public.users u on u.id = d.reporting_manager_user_id
    where d.id = is_reporting_manager_for.doctor_id
      and u.auth_user_id = auth.uid()
      and u.is_active
  );
$$;

comment on function app.is_reporting_manager_for(uuid) is
  'Spec §4/§12. True when the caller is the named Reporting Manager for the doctor, which is what grants the complaint/review visibility toggle.';

grant execute on function app.is_reporting_manager_for(uuid) to authenticated, service_role;


-- ---------------------------------------------------------------------------
-- Complaints and Reviews (spec §12)
-- ---------------------------------------------------------------------------
-- One table with a `kind` discriminator rather than two near-identical tables:
-- the fields are the same and only the default visibility differs. Covers both
-- On-Call and Permanent doctors, as of v1.3.

create table doctor_feedback (
  id                   uuid primary key default gen_random_uuid(),
  entity_id            uuid not null,
  doctor_id            uuid not null,
  branch_id            uuid not null,

  kind                 feedback_kind not null,

  -- Severity 1–5 for a complaint, stars 1–5 for a review.
  rating               smallint not null,

  category             text not null,
  -- Set when category is the catch-all "Other".
  category_other       text,
  comment              text,

  -- The duty shift this relates to, where one is known.
  shift_id             uuid,

  submitted_by_user_id uuid not null,

  -- Spec §12: reviews are visible to the doctor by default, complaints are
  -- not. Filled from `kind` by the trigger below when the caller omits it.
  is_visible_to_doctor boolean not null,

  visibility_set_by_user_id uuid,
  visibility_set_at    timestamptz,

  -- No updated_at: the content of this row never changes.
  created_at           timestamptz not null default now(),

  constraint doctor_feedback_rating_range check (rating between 1 and 5),

  constraint doctor_feedback_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint doctor_feedback_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete restrict,
  constraint doctor_feedback_shift_fkey
    foreign key (entity_id, shift_id) references shifts (entity_id, id) on delete set null,
  constraint doctor_feedback_submitted_by_fkey
    foreign key (entity_id, submitted_by_user_id) references users (entity_id, id) on delete restrict,
  constraint doctor_feedback_visibility_set_by_fkey
    foreign key (entity_id, visibility_set_by_user_id) references users (entity_id, id) on delete set null
);

comment on table doctor_feedback is
  'Complaints and reviews against a doctor (spec §12). Immutable once submitted; only the visibility flag may change, and only by the Reporting Manager.';
comment on column doctor_feedback.is_visible_to_doctor is
  'Spec §12. Defaults to true for a review and false for a complaint. The doctor''s Reporting Manager may override it per entry.';

-- Spec §12 default visibility, applied per kind.
create or replace function app.default_feedback_visibility()
returns trigger
language plpgsql
as $$
begin
  if new.is_visible_to_doctor is null then
    new.is_visible_to_doctor := (new.kind = 'review');
  end if;
  return new;
end;
$$;

comment on function app.default_feedback_visibility() is
  'Applies spec §12''s per-kind default: a review is visible to the doctor, a complaint is not.';

create trigger default_feedback_visibility
  before insert on doctor_feedback
  for each row execute function app.default_feedback_visibility();


-- Spec §12: immutable once submitted. Everything except the visibility toggle
-- is frozen, so an author cannot revise a complaint after the fact.
create or replace function app.guard_feedback_immutable()
returns trigger
language plpgsql
as $$
begin
  if new.id is distinct from old.id
     or new.entity_id is distinct from old.entity_id
     or new.doctor_id is distinct from old.doctor_id
     or new.branch_id is distinct from old.branch_id
     or new.kind is distinct from old.kind
     or new.rating is distinct from old.rating
     or new.category is distinct from old.category
     or new.category_other is distinct from old.category_other
     or new.comment is distinct from old.comment
     or new.shift_id is distinct from old.shift_id
     or new.submitted_by_user_id is distinct from old.submitted_by_user_id
     or new.created_at is distinct from old.created_at
  then
    raise exception
      'Complaints and reviews are immutable once submitted (spec section 12). Only visibility may be changed.'
      using errcode = 'raise_exception';
  end if;

  return new;
end;
$$;

comment on function app.guard_feedback_immutable() is
  'Spec §12 immutability. Permits only the visibility columns to change on an existing complaint or review.';

create trigger guard_feedback_immutable
  before update on doctor_feedback
  for each row execute function app.guard_feedback_immutable();

create index doctor_feedback_entity_id_idx on doctor_feedback (entity_id);
create index doctor_feedback_doctor_idx on doctor_feedback (doctor_id, created_at desc);
create index doctor_feedback_branch_idx on doctor_feedback (branch_id, created_at desc);


-- ---------------------------------------------------------------------------
-- Activity / Audit trail (spec §4)
-- ---------------------------------------------------------------------------
-- One row per changed field: "who changed what, when, old value → new value".
-- Values are held as text because the table spans every entity in the schema
-- and the audit view only ever displays them.
--
-- Append-only. There is no UPDATE or DELETE policy, and the trigger below
-- blocks both even for a connection that bypasses RLS.

create table audit_logs (
  id             uuid primary key default gen_random_uuid(),
  entity_id      uuid not null references entities (id) on delete cascade,

  -- Null for a change made by a scheduled job rather than a person.
  actor_user_id  uuid,

  table_name     text not null,
  record_id      uuid,
  action         audit_action not null,

  -- Null on insert and delete, where the whole row is the change.
  field_name     text,
  old_value      text,
  new_value      text,

  -- Short human-readable note, e.g. "Check-in corrected before fee report".
  context        text,

  occurred_at    timestamptz not null default now(),

  constraint audit_logs_actor_fkey
    foreign key (entity_id, actor_user_id) references users (entity_id, id) on delete set null
);

comment on table audit_logs is
  'Append-only activity trail (spec §4). One row per changed field, showing who changed what and the old and new values.';

create or replace function app.guard_audit_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception
    'audit_logs is append-only (spec section 4): entries cannot be modified or deleted.'
    using errcode = 'raise_exception';
end;
$$;

comment on function app.guard_audit_append_only() is
  'Spec §4. Makes the activity trail genuinely append-only, including for connections that bypass RLS.';

create trigger guard_audit_append_only
  before update or delete on audit_logs
  for each row execute function app.guard_audit_append_only();

create index audit_logs_entity_time_idx on audit_logs (entity_id, occurred_at desc);
create index audit_logs_record_idx on audit_logs (table_name, record_id);
create index audit_logs_actor_idx on audit_logs (actor_user_id, occurred_at desc);


-- ---------------------------------------------------------------------------
-- Web Push subscriptions (spec §10, §15)
-- ---------------------------------------------------------------------------
-- Storage for the installable PWA's push subscriptions. One row per device per
-- user, since a doctor may install the app on a phone and a tablet.

create table push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  entity_id    uuid not null,
  user_id      uuid not null,

  endpoint     text not null unique,
  p256dh_key   text not null,
  auth_key     text not null,

  user_agent   text,
  is_active    boolean not null default true,
  last_used_at timestamptz,

  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint push_subscriptions_user_fkey
    foreign key (entity_id, user_id) references users (entity_id, id) on delete cascade
);

comment on table push_subscriptions is
  'Web Push subscriptions for the installable PWA (spec §10, §15). One row per device.';

create trigger set_updated_at before update on push_subscriptions
  for each row execute function extensions.moddatetime (updated_at);

create index push_subscriptions_entity_id_idx on push_subscriptions (entity_id);
create index push_subscriptions_user_idx on push_subscriptions (user_id) where is_active;


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table doctor_feedback    enable row level security;
alter table audit_logs         enable row level security;
alter table push_subscriptions enable row level security;

-- A doctor sees only the entries marked visible to them. Spec §12 makes that
-- the point of the flag, so it is enforced here rather than filtered in the UI.
create policy doctor_feedback_select on doctor_feedback
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (doctor_id = (select app.current_doctor_id())
         and is_visible_to_doctor)
        or (select app.is_entity_admin())
        or (select app.is_reporting_manager_for(doctor_id))
        or ((select app.has_permission('feedback.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );

-- Spec §12: logged by any authorised user after a doctor's duty shift. The
-- author must be recorded as themselves.
create policy doctor_feedback_insert on doctor_feedback
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and submitted_by_user_id = (select app.current_user_id())
    and (select app.has_permission('feedback.create'))
  );

-- Only the visibility toggle is mutable, and the trigger above enforces which
-- columns that means. This policy decides who may attempt it.
create policy doctor_feedback_update_visibility on doctor_feedback
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      (select app.is_entity_admin())
      or (select app.is_reporting_manager_for(doctor_id))
    )
  )
  with check (entity_id = (select app.current_entity_id()));

-- No delete policy: feedback is part of the permanent record.


-- Spec §4: the Super Admin always sees the activity trail; anyone else needs
-- the Activity Log module permission.
create policy audit_logs_select on audit_logs
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or (select app.has_permission('activity_log.view'))
      )
    )
  );

create policy audit_logs_insert on audit_logs
  for insert to authenticated
  with check (entity_id = (select app.current_entity_id()));

-- No update or delete policy: the trail is append-only, and the trigger above
-- enforces that even where RLS does not apply.


create policy push_subscriptions_own on push_subscriptions
  for all to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and user_id = (select app.current_user_id())
  )
  with check (
    entity_id = (select app.current_entity_id())
    and user_id = (select app.current_user_id())
  );
