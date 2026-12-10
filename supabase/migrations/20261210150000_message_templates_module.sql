-- Message Templates module (Settings → Message Templates), Ibrahim 10 Dec 2026.
--
-- Four channels, one screen:
--   email         wording lives where it already did, in notification_rules
--                 (email_subject / email_body / email_enabled). Not duplicated.
--   whatsapp      click-to-chat (wa.me) messages a staff member sends by hand.
--                 The open-shift message stays in message_templates; the
--                 per-event ones are rows here. Always on, no switch.
--   sms           automatic, needs a paid SMS gateway (none connected yet).
--   whatsapp_api  automatic, needs a WhatsApp Business API provider (none yet).
--
-- Defaults live in code (src/lib/templates/catalogue.ts) and every tenant,
-- existing or new, sees all of them immediately. A row here is a tenant's
-- edit of one template (and/or its on/off), so nothing needs seeding at
-- provisioning or backfilling, and a new event added in code appears in
-- every tenant without a data migration.
--
-- Permissions: templates.view (open the module, read-only) and
-- templates.manage (edit, switch on/off). The tenant super admin grants them
-- per role in Role Master, like any other permission.

insert into permissions (code, module, label, description, sort_order) values
  ('templates.view',   'Message Templates', 'View message templates',
    'Open Settings → Message Templates and read every email, SMS and WhatsApp template.', 140),
  ('templates.manage', 'Message Templates', 'Create and edit message templates',
    'Edit template wording, switch individual templates on or off, and switch the SMS and WhatsApp API channels on or off.', 141)
on conflict (code) do nothing;

-- Whoever could already edit notification wording (Settings → Notifications)
-- keeps that ability here: strictly additive, nobody loses access.
insert into role_permissions (entity_id, role_id, permission_code)
select rp.entity_id, rp.role_id, c.code
from role_permissions rp
cross join (values ('templates.view'), ('templates.manage')) as c(code)
where rp.permission_code = 'settings.organisation.manage'
on conflict do nothing;


-- ---------------------------------------------------------------------------
-- Per-tenant template edits for sms / whatsapp_api / whatsapp (link)
-- ---------------------------------------------------------------------------

create table channel_templates (
  id                   uuid primary key default gen_random_uuid(),
  entity_id            uuid not null references entities (id) on delete cascade,

  channel              text not null,
  template_key         text not null,
  body                 text,
  enabled              boolean not null default true,
  -- The id the provider knows the template by: an Indian DLT template id for
  -- SMS, the approved template name for WhatsApp API. Unused until a
  -- provider is connected.
  provider_template_id text,

  created_by_user_id   uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),

  constraint channel_templates_channel_check check (channel in ('sms', 'whatsapp_api', 'whatsapp')),
  constraint channel_templates_key_format check (template_key ~ '^[a-z_]{3,60}$'),
  constraint channel_templates_body_length check (body is null or char_length(btrim(body)) between 1 and 2000),
  constraint channel_templates_provider_id_length check (provider_template_id is null or char_length(provider_template_id) between 1 and 120),
  -- A link template can't be switched off (Ibrahim's rule).
  constraint channel_templates_whatsapp_always_on check (channel <> 'whatsapp' or enabled),
  constraint channel_templates_entity_channel_key_unique unique (entity_id, channel, template_key),

  constraint channel_templates_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null
);

comment on table channel_templates is
  'A tenant''s edit of one SMS, WhatsApp API or WhatsApp link template: its text (null = built-in default) and whether it is on. No row = built-in default, on.';

create trigger set_updated_at before update on channel_templates
  for each row execute function extensions.moddatetime (updated_at);

create trigger audit_row after insert or update or delete on channel_templates
  for each row execute function app.audit_row();

-- The unique key (entity_id, channel, template_key) serves the Settings tab
-- list; this one serves the dispatcher's per-event lookup across channels.
create index channel_templates_entity_key_idx on channel_templates (entity_id, template_key);
create index channel_templates_created_by_fk_idx on channel_templates (entity_id, created_by_user_id);

alter table channel_templates enable row level security;

create policy channel_templates_select on channel_templates
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.has_permission('templates.view')) or (select app.has_permission('templates.manage'))))
  );

create policy channel_templates_write on channel_templates
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('templates.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('templates.manage')))
  );

revoke all on channel_templates from anon;


-- ---------------------------------------------------------------------------
-- Channel master switches (SMS, WhatsApp API)
-- ---------------------------------------------------------------------------
-- No row = off. Both start off because no provider is connected: switching
-- one on before a provider exists sends nothing and says so on screen.

create table message_channel_settings (
  id                 uuid primary key default gen_random_uuid(),
  entity_id          uuid not null references entities (id) on delete cascade,

  channel            text not null,
  enabled            boolean not null default false,

  created_by_user_id uuid,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint message_channel_settings_channel_check check (channel in ('sms', 'whatsapp_api')),
  constraint message_channel_settings_entity_channel_unique unique (entity_id, channel),

  constraint message_channel_settings_created_by_fkey
    foreign key (entity_id, created_by_user_id) references users (entity_id, id) on delete set null
);

comment on table message_channel_settings is
  'Per-tenant master switch for an automatic channel that needs a paid provider (SMS, WhatsApp API). No row = off.';

create trigger set_updated_at before update on message_channel_settings
  for each row execute function extensions.moddatetime (updated_at);

create trigger audit_row after insert or update or delete on message_channel_settings
  for each row execute function app.audit_row();

create index message_channel_settings_created_by_fk_idx on message_channel_settings (entity_id, created_by_user_id);

alter table message_channel_settings enable row level security;

create policy message_channel_settings_select on message_channel_settings
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.has_permission('templates.view')) or (select app.has_permission('templates.manage'))))
  );

create policy message_channel_settings_write on message_channel_settings
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('templates.manage')))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and (select app.has_permission('templates.manage')))
  );

revoke all on message_channel_settings from anon;


-- ---------------------------------------------------------------------------
-- Let templates.manage write the email wording and the open-shift WhatsApp
-- message, which live in existing tables. ALTER POLICY, not drop+create
-- (drops trip the destructive-statement gate).
-- ---------------------------------------------------------------------------

alter policy notification_rules_write on notification_rules
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.has_permission('settings.organisation.manage')) or (select app.has_permission('templates.manage'))))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.has_permission('settings.organisation.manage')) or (select app.has_permission('templates.manage'))))
  );

alter policy message_templates_write on message_templates
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.has_permission('settings.organisation.manage')) or (select app.has_permission('templates.manage'))))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.has_permission('settings.organisation.manage')) or (select app.has_permission('templates.manage'))))
  );
