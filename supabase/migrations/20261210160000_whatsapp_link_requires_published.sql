-- Ibrahim (10 Dec 2026): the "WhatsApp <doctor>" link on a shift, and its
-- "Copy message" twin, let a scheduler notify a doctor before the shift is
-- even published. Most tenants are fine with that -- it's how an admin tells
-- a doctor a shift is coming before it's officially out. But on request this
-- can be tightened so the doctor is only contacted once the shift is real.
--
-- Off by default: nothing changes until a tenant turns it on in
-- Settings > Organisation.
alter table entities
  add column whatsapp_link_requires_published boolean not null default false;

comment on column entities.whatsapp_link_requires_published is
  'Settings > Organisation. When true, the "WhatsApp <doctor>" link and "Copy message" button for a shift only show once that shift is published; a draft shows neither. When false (default), both show regardless of publish status.';
