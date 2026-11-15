-- ShiftDesk — Forced first-login password change, and onboarding checklist state
--
-- Light Blue standard (Product Blueprint §6 and §10).
--
-- §6: "Force password change on first login for admin-created accounts."
-- ShiftDesk has no self-signup — every account is created by an admin, who
-- therefore knows the password they typed. Until the user replaces it, the
-- admin can sign in as them, and anything that account approves is
-- repudiable. The flag is what lets the app refuse to do anything else until
-- the password is theirs alone.
--
-- §10: the post-first-login checklist. Steps live in a catalogue table rather
-- than in application code, so adding one is a row and not a deploy, and so
-- a half-finished checklist can be reported on across clients.

-- ---------------------------------------------------------------------------
-- Forced password change
-- ---------------------------------------------------------------------------

alter table users
  add column must_change_password boolean not null default true,
  add column password_changed_at timestamptz;

comment on column users.must_change_password is
  'True until the user has set a password only they know. Defaults true because every ShiftDesk account is admin-created (Product Blueprint §6) — there is no self-signup.';

comment on column users.password_changed_at is
  'When the user last set their own password. Null means they are still on the one an admin issued.';

-- ---------------------------------------------------------------------------
-- Onboarding checklist
-- ---------------------------------------------------------------------------
-- Platform catalogue: shared by every client, so no entity_id, matching
-- permissions / doctor_categories / leave_types.

create table onboarding_steps (
  key          text primary key,
  label        text not null,
  description  text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);

comment on table onboarding_steps is
  'The post-first-login checklist (Product Blueprint §10). Rows, not code, so a new step does not need a migration.';

-- Progress is per client. Presence of a row means done; there is no boolean,
-- because "when" and "by whom" are the parts worth having later and a
-- completed step is never un-completed.
create table entity_onboarding_progress (
  entity_id            uuid not null references entities (id) on delete cascade,
  step_key             text not null references onboarding_steps (key),
  completed_at         timestamptz not null default now(),
  completed_by_user_id uuid,
  primary key (entity_id, step_key),
  constraint entity_onboarding_progress_user_fkey
    foreign key (entity_id, completed_by_user_id)
    references users (entity_id, id)
);

comment on table entity_onboarding_progress is
  'Which onboarding steps a client has finished. A row is a completed step.';

comment on constraint entity_onboarding_progress_user_fkey
  on entity_onboarding_progress is
  'Composite on (entity_id, id): a step cannot be attributed to another client''s user.';

create index entity_onboarding_progress_entity_idx
  on entity_onboarding_progress (entity_id);

alter table entities
  add column onboarding_dismissed_at timestamptz;

comment on column entities.onboarding_dismissed_at is
  'When the client dismissed the checklist. Dismissable once every step is done (Product Blueprint §10).';

-- ---------------------------------------------------------------------------
-- Seed the steps
-- ---------------------------------------------------------------------------
-- The first four are the blueprint's. The fifth is ShiftDesk's own first
-- action: a roster is the thing this product exists to produce, and a client
-- who has not published one has not started using it.

insert into onboarding_steps (key, label, description, sort_order) values
  ('organisation_profile', 'Complete your organisation profile',
   'Legal name, PAN, address and support contact.', 10),
  ('first_branch',         'Add your first branch',
   'A branch is where shifts are rostered and attendance is marked.', 20),
  ('invite_team',          'Invite your team',
   'Create logins for the people who will manage rosters and approvals.', 30),
  ('configure_settings',   'Configure your settings',
   'Shift master, wage rates, round-off bands and leave quotas.', 40),
  ('publish_first_roster', 'Publish your first roster',
   'Assign doctors to shifts and publish the schedule.', 50)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
-- Supabase auto-enables RLS on new tables in public, and a table with RLS on
-- and no policy denies everything. These are stated explicitly anyway so the
-- intent is in the migration rather than inferred from a platform default.

alter table onboarding_steps            enable row level security;
alter table entity_onboarding_progress  enable row level security;

-- Catalogue: read for every signed-in user, write for platform staff.
create policy onboarding_steps_read on onboarding_steps
  for select to authenticated using (true);

create policy onboarding_steps_write on onboarding_steps
  for all to authenticated
  using ((select app.is_platform_admin()))
  with check ((select app.is_platform_admin()));

-- Progress: anyone in the client can see how far along it is; only an entity
-- admin, or someone who may edit the organisation profile, can tick a step.
create policy entity_onboarding_progress_select on entity_onboarding_progress
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or entity_id = (select app.current_entity_id())
  );

create policy entity_onboarding_progress_write on entity_onboarding_progress
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or (select app.has_permission('settings.organisation.manage'))
      )
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or (select app.has_permission('settings.organisation.manage'))
      )
    )
  );
