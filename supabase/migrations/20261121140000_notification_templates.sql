-- Notification controls, per entity.
--
-- 1. Org-wide master switches for push and email, on top of the per-branch
--    push toggle in `branches.push_notifications_enabled`: the branch toggle
--    answers "does this branch get push", these answer "does this org send
--    push / email at all", so an org-wide pause doesn't mean walking every
--    branch.
--
-- 2. `notification_rules`: one row per (entity, event) the admin has changed.
--    An event is a workflow step the app already knows about (leave approved,
--    swap awaiting approval, open shift posted, ...). A row says whether that
--    event sends push and/or email, to which audiences, and with what text.
--    No row means the built-in default in `lib/notifications/events.ts`, so a
--    fresh entity needs zero rows to behave sensibly, and a null text column
--    means "use the default wording" for just that field.
--
--    `audiences` holds codes rather than foreign keys because most audiences
--    are relative to the event ("the doctor concerned", "the approver at this
--    branch"); a role is written as 'role:<uuid>' and simply matches nobody
--    once that role is deleted.
--
-- 3. `message_templates`: WhatsApp message text a staff member sends by hand
--    (the open-shift message), one row per (entity, key) override.

alter table entities
  add column push_notifications_master_enabled boolean not null default true,
  add column email_notifications_master_enabled boolean not null default true,
  add column default_pay_type_note text not null default 'Immediately after shift ends.';

alter table entities
  add constraint entities_default_pay_type_note_length
    check (char_length(btrim(default_pay_type_note)) between 2 and 200);


-- ---------------------------------------------------------------------------
-- Per-event push/email rules
-- ---------------------------------------------------------------------------

create table notification_rules (
  id                 uuid primary key default gen_random_uuid(),
  entity_id          uuid not null references entities (id) on delete cascade,

  event_key          text not null,
  push_enabled       boolean not null default true,
  email_enabled      boolean not null default true,
  audiences          text[] not null default '{}',

  push_title         text,
  push_body          text,
  email_subject      text,
  email_body         text,

  created_by_user_id uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint notification_rules_event_key_format check (event_key ~ '^[a-z_]{3,60}$'),
  constraint notification_rules_audiences_count check (cardinality(audiences) <= 30),
  constraint notification_rules_push_title_length check (push_title is null or char_length(push_title) between 1 and 120),
  constraint notification_rules_push_body_length check (push_body is null or char_length(push_body) between 1 and 500),
  constraint notification_rules_email_subject_length check (email_subject is null or char_length(email_subject) between 1 and 200),
  constraint notification_rules_email_body_length check (email_body is null or char_length(email_body) between 1 and 4000),
  constraint notification_rules_entity_event_unique unique (entity_id, event_key),

  constraint notification_rules_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null
);

comment on table notification_rules is
  'Per-entity override of one notification event: push/email on or off, who receives it, and its wording. No row means the built-in default.';
comment on column notification_rules.audiences is
  'Who receives it: doctor, approvers, branch_manager, admins, or role:<role uuid>.';

create trigger set_updated_at before update on notification_rules
  for each row execute function extensions.moddatetime (updated_at);

create trigger audit_row after insert or update or delete on notification_rules
  for each row execute function app.audit_row();

-- The unique key serves the (entity_id, event_key) lookup on every send.
create index notification_rules_created_by_fk_idx on notification_rules (entity_id, created_by_user_id);

alter table notification_rules enable row level security;

create policy notification_rules_select on notification_rules
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or entity_id = (select app.current_entity_id())
  );

create policy notification_rules_write on notification_rules
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.organisation.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.organisation.manage')))
  );

revoke all on notification_rules from anon;


-- ---------------------------------------------------------------------------
-- WhatsApp message templates
-- ---------------------------------------------------------------------------

create table message_templates (
  id                 uuid primary key default gen_random_uuid(),
  entity_id          uuid not null references entities (id) on delete cascade,

  key                text not null,
  channel            text not null,
  body               text not null,

  created_by_user_id uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint message_templates_channel_check check (channel in ('whatsapp')),
  constraint message_templates_body_length check (char_length(btrim(body)) between 1 and 1000),
  constraint message_templates_entity_key_unique unique (entity_id, key),

  constraint message_templates_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null
);

comment on table message_templates is
  'Per-entity override of a hand-sent WhatsApp message''s text, by key (e.g. whatsapp_open_shift). No row means the built-in default.';

create trigger set_updated_at before update on message_templates
  for each row execute function extensions.moddatetime (updated_at);

create trigger audit_row after insert or update or delete on message_templates
  for each row execute function app.audit_row();

create index message_templates_created_by_fk_idx on message_templates (entity_id, created_by_user_id);

alter table message_templates enable row level security;

create policy message_templates_select on message_templates
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or entity_id = (select app.current_entity_id())
  );

create policy message_templates_write on message_templates
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.organisation.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('settings.organisation.manage')))
  );

revoke all on message_templates from anon;
