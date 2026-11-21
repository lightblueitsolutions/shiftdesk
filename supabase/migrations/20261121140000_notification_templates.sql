-- Org-level master switches for push/email, on top of the per-branch push
-- toggle already in `branches.push_notifications_enabled`: the branch toggle
-- answers "does this branch get push", these answer "does this org send push
-- / email at all", so an org-wide pause doesn't require walking every branch.
--
-- `message_templates` holds the one piece Ibrahim actually asked to
-- customise: the text of a notification. One row per (entity, key); a
-- missing row means "use the built-in default", which is how a fresh entity
-- needs zero rows to behave exactly as before this migration. `channel`
-- distinguishes push (customisable body for the shift-assigned / leave /
-- swap / offer-decision pushes) from whatsapp (the open-shift message a
-- staff member sends a candidate doctor by hand).

alter table entities
  add column push_notifications_master_enabled boolean not null default true,
  add column email_notifications_master_enabled boolean not null default true,
  add column default_pay_type_note text not null default 'Immediately after shift ends.';

create table message_templates (
  id                 uuid primary key default gen_random_uuid(),
  entity_id          uuid not null references entities (id) on delete cascade,

  key                text not null,
  channel            text not null,
  body               text not null,

  created_by_user_id uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint message_templates_channel_check check (channel in ('push', 'whatsapp')),
  constraint message_templates_body_length check (char_length(btrim(body)) between 1 and 1000),
  constraint message_templates_entity_key_unique unique (entity_id, key),

  constraint message_templates_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null
);

comment on table message_templates is
  'Per-entity override of a notification''s text, by key (e.g. push:shift_assigned, whatsapp:open_shift). No row for a key means the built-in default is used.';

create trigger set_updated_at before update on message_templates
  for each row execute function extensions.moddatetime (updated_at);

create trigger audit_row after insert or update or delete on message_templates
  for each row execute function app.audit_row();

create index message_templates_entity_idx on message_templates (entity_id);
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
