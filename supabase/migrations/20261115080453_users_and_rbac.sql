-- ShiftDesk — Users and custom RBAC
--
-- Spec §4: the platform ships no fixed roles. Each clinic admin creates roles
-- with their own names and picks module permissions for them. So `roles` is a
-- tenant table, while the catalogue of permissions it draws from is platform
-- data (20261115000200_platform_catalogue.sql).
--
-- Two designations sit outside the role system entirely, exactly as the spec
-- describes them: "Approver" is a flag that can be set on any user whatever
-- their role, and the Entity Super Admin is a flag rather than a role so that
-- it cannot be accidentally deleted along with a custom role.
--
-- RLS is applied in 20261115000700_rls_tenancy.sql.

-- ---------------------------------------------------------------------------
-- Composite uniqueness on branches
-- ---------------------------------------------------------------------------
-- Child tables below reference (entity_id, id) pairs rather than the bare id,
-- so that a foreign key can never link rows belonging to two different
-- tenants. Postgres requires a unique constraint on the referenced columns.

alter table branches
  add constraint branches_id_entity_unique unique (entity_id, id);


-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------

create table roles (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references entities (id) on delete cascade,

  name        text not null,
  description text,

  -- Seeded roles the tenant may edit permissions on but not delete, so that a
  -- clinic cannot leave its doctors with no role to be assigned to.
  is_system   boolean not null default false,

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint roles_name_unique_per_entity unique (entity_id, name),
  -- Referenced by role_permissions and users to pin both sides to one tenant.
  constraint roles_id_entity_unique unique (entity_id, id)
);

comment on table roles is
  'Tenant-defined roles (spec §4). Names and permission sets are chosen by the clinic admin, not shipped by the platform.';

create trigger set_updated_at before update on roles
  for each row execute function extensions.moddatetime (updated_at);

create index roles_entity_id_idx on roles (entity_id);


-- ---------------------------------------------------------------------------
-- Role → permission grants
-- ---------------------------------------------------------------------------
-- entity_id is denormalised from `roles` so that RLS can filter this table
-- without a join. Kept honest by the composite foreign key below.

create table role_permissions (
  entity_id       uuid not null,
  role_id         uuid not null,
  permission_code text not null references permissions (code) on delete cascade,
  created_at      timestamptz not null default now(),

  primary key (role_id, permission_code),

  -- Guarantees role_permissions.entity_id always matches roles.entity_id, so
  -- the denormalised column can never drift.
  constraint role_permissions_role_fkey
    foreign key (entity_id, role_id) references roles (entity_id, id) on delete cascade
);

comment on table role_permissions is
  'Which module permissions each tenant role grants (spec §4).';
comment on column role_permissions.entity_id is
  'Denormalised from roles so RLS filters without a join. Held consistent by the composite FK to roles (entity_id, id).';

create index role_permissions_entity_id_idx on role_permissions (entity_id);
create index role_permissions_permission_code_idx on role_permissions (permission_code);


-- ---------------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------------

create table users (
  id              uuid primary key default gen_random_uuid(),
  entity_id       uuid not null references entities (id) on delete cascade,

  -- Null until the invited user has an auth identity. A staff record can be
  -- created and assigned branches before anyone signs in as them.
  auth_user_id    uuid unique references auth.users (id) on delete set null,

  -- Ibrahim's requirement: the login form takes a username, not an email.
  -- Supabase Auth is email-native, so sign-in resolves username → email
  -- server-side (20261115001400_username_auth.sql). Unique platform-wide
  -- rather than per Entity, because the login form has no tenant selector to
  -- disambiguate with.
  username        citext not null unique,
  email           citext not null,

  full_name       text not null,
  phone           text,

  -- One role per user (spec §4). Null is allowed so a user can be created
  -- before their role is decided; application logic treats it as no access.
  -- The foreign key is composite (see below) so the role must belong to the
  -- same Entity as the user.
  role_id         uuid,

  -- Spec §2: the Entity-level Super Admin, who sees every Branch under the
  -- Entity regardless of branch assignment.
  is_entity_admin boolean not null default false,

  -- Spec §4: "Approver is not a role — it is a designation that can be
  -- assigned to any user in the organisation, regardless of their role."
  is_approver     boolean not null default false,

  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  -- Needed as a target for the composite FK on user_branches.
  constraint users_id_entity_unique unique (entity_id, id)
);

comment on table users is
  'A staff or doctor login within an Entity. On-Call doctors have no row here: spec §3 makes them records only, with no ShiftDesk login.';
comment on column users.username is
  'Login identifier. Unique platform-wide because the login form resolves username to email with no tenant selector.';
comment on column users.is_approver is
  'Designation, not a role (spec §4). Can approve leave, swap/offer requests and regularisations.';

create trigger set_updated_at before update on users
  for each row execute function extensions.moddatetime (updated_at);

create index users_entity_id_idx on users (entity_id);
create index users_auth_user_id_idx on users (auth_user_id);
create index users_role_id_idx on users (role_id);

-- Keep the assigned role within the same Entity as the user.
alter table users
  add constraint users_role_fkey
  foreign key (entity_id, role_id) references roles (entity_id, id) on delete set null;


-- ---------------------------------------------------------------------------
-- Branch assignment
-- ---------------------------------------------------------------------------
-- Spec §2: any user can be assigned to one or more Branches, and their access
-- level is the same at every Branch they are assigned to. Permissions live on
-- the role, never on the user-Branch pair — so this table carries no columns
-- beyond the link itself.

create table user_branches (
  entity_id  uuid not null,
  user_id    uuid not null,
  branch_id  uuid not null references branches (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (user_id, branch_id),

  constraint user_branches_user_fkey
    foreign key (entity_id, user_id) references users (entity_id, id) on delete cascade,
  constraint user_branches_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete cascade
);

comment on table user_branches is
  'Which Branches a user is assigned to (spec §2). Deliberately holds no permission columns: access level is identical at every assigned Branch.';

create index user_branches_entity_id_idx on user_branches (entity_id);
create index user_branches_branch_id_idx on user_branches (branch_id);


-- ---------------------------------------------------------------------------
-- Branch references back to users
-- ---------------------------------------------------------------------------
-- Added here rather than in the branches migration because of the circular
-- dependency: user_branches needs branches, and these need users.

alter table branches
  -- Branch Master → Branch Manager. Spec §4: a doctor's Reporting Manager
  -- defaults to the Branch Manager of their Home Branch.
  add column branch_manager_user_id uuid,
  -- Spec §8: who receives the late check-in alert email for this branch.
  add column late_alert_recipient_user_id uuid;

alter table branches
  add constraint branches_manager_fkey
    foreign key (entity_id, branch_manager_user_id)
    references users (entity_id, id) on delete set null,
  add constraint branches_late_alert_recipient_fkey
    foreign key (entity_id, late_alert_recipient_user_id)
    references users (entity_id, id) on delete set null;

comment on column branches.branch_manager_user_id is
  'Branch Manager (spec §4). Seeds the Reporting Manager default for doctors whose Home Branch this is.';

create index branches_manager_user_id_idx on branches (branch_manager_user_id);
