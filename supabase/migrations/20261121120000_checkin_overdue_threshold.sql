-- The "forgot to check out" warning (self-clock.tsx) was hardcoded at 14
-- hours. Ibrahim asked for a default of 18 hours, settable per organisation
-- from Settings — a single org-wide value, the same shape as
-- default_tds_rate, not a per-branch one: every branch runs the same shift
-- patterns, so there is no case yet for two thresholds in one entity.
alter table entities
  add column checkin_overdue_hours smallint not null default 18
    constraint entities_checkin_overdue_hours_range check (checkin_overdue_hours between 1 and 72);
