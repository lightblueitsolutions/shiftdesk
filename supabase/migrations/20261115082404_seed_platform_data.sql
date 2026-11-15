-- ShiftDesk — Platform catalogue seed data
--
-- Reference rows owned by Light Blue IT Solutions, not by any tenant. Every
-- statement is idempotent so re-running the migration set against an existing
-- database is safe.
--
-- The permission codes below are the complete vocabulary the RLS policies in
-- earlier migrations check against. A clinic admin composes roles out of these
-- (spec §4); the platform does not ship any role.

insert into permissions (code, module, label, description, sort_order) values
  ('dashboard.view',               'Dashboard',            'View dashboard',                      null, 10),

  ('doctors.view',                 'Doctors',              'View doctors',                        null, 20),
  ('doctors.manage',               'Doctors',              'Create and edit doctors',             null, 21),
  ('oncall.view',                  'Doctors',              'View the on-call pool',               'Spec §5 two-list backfill view', 22),
  ('oncall.manage',                'Doctors',              'Manage the on-call pool',             null, 23),

  ('schedule.view',                'Schedule',             'View the schedule',                   null, 30),
  ('schedule.manage',              'Schedule',             'Assign and edit shifts',              null, 31),
  ('schedule.publish',             'Schedule',             'Publish the schedule',                'Spec §6: makes draft changes visible to doctors', 32),
  ('schedule.export',              'Schedule',             'Export the day schedule image',       'Spec §13', 33),

  ('timesheets.view',              'Timesheets',           'View timesheets',                     null, 40),
  ('timesheets.manage',            'Timesheets',           'Record counter check-in and correct times', 'Spec §8: the Front Office role', 41),

  ('requests.view',                'Shift Requests',       'View swap and offer requests',        null, 50),
  ('requests.manage',              'Shift Requests',       'Post and administer shift offers',    null, 51),

  ('leave.view',                   'Leave',                'View leave requests',                 null, 60),
  ('leave.approve',                'Leave',                'Approve or reject leave',             null, 61),

  ('wage.view',                    'Wage & Fee',           'View wage and fee data',              null, 70),
  ('wage.manage',                  'Wage & Fee',           'Adjust fees and generate reports',    'Spec §9: includes locking the month', 71),

  ('reports.view',                 'Reports',              'View reports',                        'Spec §14 report catalogue', 80),

  ('branches.view',                'Branches',             'View branches',                       null, 90),
  ('branches.manage',              'Branches',             'Create and edit branches',            null, 91),

  ('users.view',                   'Users & Roles',        'View users',                          null, 100),
  ('users.manage',                 'Users & Roles',        'Create and edit users',               null, 101),
  ('roles.manage',                 'Users & Roles',        'Create and edit roles',               null, 102),

  ('activity_log.view',            'Activity Log',         'View the activity log',               'Spec §4: Super Admins always have this', 110),

  ('feedback.view',                'Complaints & Reviews', 'View complaints and reviews',         null, 120),
  ('feedback.create',              'Complaints & Reviews', 'Log a complaint or review',           null, 121),

  ('settings.organisation.manage', 'Settings',             'Edit the organisation profile',       null, 130),
  ('settings.entity.manage',       'Settings',             'Edit entity-wide toggles',            'Spec §7: Shift Swap and Offer settings', 131),
  ('settings.shift.manage',        'Settings',             'Edit the shift master and round-off bands', null, 132),
  ('settings.wage.manage',         'Settings',             'Edit the wage master and doctor rates', null, 133)
on conflict (code) do nothing;


-- ---------------------------------------------------------------------------
-- Doctor categories (spec §3)
-- ---------------------------------------------------------------------------
-- Both seeded categories are Section 194J at 10%. Spec §1 is explicit that V1
-- has no salaried doctors and no Section 192. Because every behavioural
-- difference is a column rather than a code branch, adding a salaried category
-- later is an INSERT here, not a migration.

insert into doctor_categories (
  code, name, description,
  can_have_login, allows_self_checkin, requires_home_branch,
  has_shift_template, eligible_for_swap, eligible_for_offer, has_portal_access,
  tds_section, default_tds_rate, sort_order
) values
  (
    'permanent', 'Permanent',
    'Scheduled doctor with a fixed weekly template. Attendance and fee fully tracked in-system.',
    true, true, true,
    true, true, true, true,
    '194J', 10.00, 1
  ),
  (
    'on_call', 'On-Call',
    'Backfill pool used when a Permanent doctor is on leave. Records only: no login, no portal, duty recorded manually by HR.',
    false, false, false,
    false, false, false, false,
    '194J', 10.00, 2
  )
on conflict (code) do nothing;


-- ---------------------------------------------------------------------------
-- Leave types (spec §11)
-- ---------------------------------------------------------------------------
-- Names are fixed platform-wide and changed only by Light Blue, directly in
-- this table. There is deliberately no Entity-facing settings screen.

insert into leave_types (
  code, name, description,
  is_paid, has_quota, min_notice_days, allows_retroactive, sort_order
) values
  (
    'casual', 'Casual Leave',
    'Unpaid and quota-capped per month. Must be filed at least 2 days before the earliest date in the request.',
    false, true, 2, false, 1
  ),
  (
    'emergency', 'Emergency Leave',
    'Unpaid with no quota. May be filed on the day of the shift or retroactively after it.',
    false, false, 0, true, 2
  )
on conflict (code) do nothing;


-- ---------------------------------------------------------------------------
-- Default round-off bands (spec §8)
-- ---------------------------------------------------------------------------
-- Bands belong to a branch, so they cannot be seeded globally — but a branch
-- created without them would silently break the round-off engine. This keeps
-- the spec's canonical numbers in one place for branch provisioning to call,
-- rather than retyping them in application code.
--
-- The two sets are intentionally asymmetric: check-in 0–20 / 21–50 / 51–59
-- against check-out 0–19 / 20–49 / 50–59. Spec §8 confirms that is not a typo.
-- Anything past the last band continues in branches.round_off_step_minutes
-- steps, which defaults to 30.

create or replace function app.seed_default_round_off_bands(target_branch_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_entity_id uuid;
begin
  select b.entity_id into target_entity_id
  from public.branches b
  where b.id = target_branch_id;

  if target_entity_id is null then
    raise exception 'Branch % does not exist', target_branch_id
      using errcode = 'foreign_key_violation';
  end if;

  insert into public.round_off_bands
    (entity_id, branch_id, kind, from_minutes, to_minutes, offset_minutes, is_grace_band)
  values
    -- Check-in: minutes late against the scheduled start.
    (target_entity_id, target_branch_id, 'checkin',   0, 20,  0, true),
    (target_entity_id, target_branch_id, 'checkin',  21, 50, 30, false),
    (target_entity_id, target_branch_id, 'checkin',  51, 59, 60, false),
    -- Check-out: minutes past the scheduled end. Anything beyond the grace
    -- band is paid overtime, at the standard rate with no premium in V1.
    (target_entity_id, target_branch_id, 'checkout',  0, 19,  0, true),
    (target_entity_id, target_branch_id, 'checkout', 20, 49, 30, false),
    (target_entity_id, target_branch_id, 'checkout', 50, 59, 60, false)
  on conflict (branch_id, kind, from_minutes) do nothing;
end;
$$;

comment on function app.seed_default_round_off_bands(uuid) is
  'Installs spec §8''s default check-in and check-out round-off bands on a branch. Called when a branch is provisioned.';

grant execute on function app.seed_default_round_off_bands(uuid) to service_role;
