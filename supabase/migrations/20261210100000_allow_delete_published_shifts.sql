-- Ibrahim (10 Dec 2026): a scheduler could already remove a draft shift from
-- the roster with no safeguard at all, but removing one that was already
-- published had no safe path — until now every delete was a bare hard delete
-- that silently cascaded into any attendance row, swap request or shift
-- offer tied to it (see deleteShiftAction before this change).
--
-- Deleting a draft is unconditional: it is never visible to the doctor, so
-- there is nothing to protect. Deleting a published shift is a per-tenant
-- choice, off by default — most tenants should route a published-shift
-- change through swap, offer or leave rather than a silent delete, but a
-- tenant that wants it can turn it on.
alter table entities
  add column allow_delete_published_shifts boolean not null default false;

comment on column entities.allow_delete_published_shifts is
  'Settings > Organisation. When false (default), a published shift cannot be removed from the roster at all — only reassigned via swap/offer/leave, or while still a draft. A draft can always be removed regardless of this setting.';
