-- ---------------------------------------------------------------------------
-- Optional employee ID on users
-- ---------------------------------------------------------------------------
-- Ibrahim: an optional staff/clinic employee code, shown in the top bar in
-- place of initials when set, and in the People list. Free text, optional,
-- unique within an organisation when set (never across tenants). On-Call
-- doctors have no `users` row (spec §3), so this does not cover them.

alter table users add column employee_id text;

comment on column users.employee_id is
  'Optional, free-text employee code. Unique per Entity when set (case-insensitive). Shown in the top bar in place of initials, and in the People list.';

-- Index rule: created in the same migration that adds the column, never a
-- follow-up. Case-insensitive so "emp-014" and "EMP-014" cannot coexist.
create unique index users_entity_id_employee_id_idx on users (entity_id, lower(employee_id)) where employee_id is not null;
