-- Spec §14: "Recipients for scheduled emails (daily OT alert, weekly/monthly
-- OT, 7th-day alert) are admin-configured per branch — same pattern as the
-- existing Late Check-in Alert." One shared recipient covers all four,
-- rather than four near-identical columns/fields for what is, in practice,
-- the same branch ops contact every time.

alter table branches
  add column scheduled_alert_recipient_user_id uuid;

alter table branches
  add constraint branches_scheduled_alert_recipient_fkey
    foreign key (entity_id, scheduled_alert_recipient_user_id)
    references users (entity_id, id) on delete set null;

comment on column branches.scheduled_alert_recipient_user_id is
  'Spec §14: receives the daily/weekly/monthly overtime and 7th-consecutive-day alert emails for this branch.';

create index branches_scheduled_alert_recipient_idx on branches (scheduled_alert_recipient_user_id);
