-- Admin on/off switch for push notifications, per branch — alongside the
-- existing late_alert_* columns, which are also branch-level toggles. A
-- disabled branch simply skips the sendPush call; subscriptions themselves
-- are untouched so re-enabling needs no re-subscribe.
alter table branches
  add column push_notifications_enabled boolean not null default true;
