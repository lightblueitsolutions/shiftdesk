-- BUG-18 (audit 11 Dec 2026): the late check-in alert email could go out
-- twice. record() called it on every save with late minutes, including the
-- check-out and later corrections of the same shift, and the "count equals
-- the branch's occurrences" test was still true on those saves.
--
-- The app now alerts only on the save that creates the check-in, and marks
-- the attendance row that triggered an alert here. A month that already has
-- a marked row for that doctor and branch never alerts again.

alter table public.attendance_records
  add column late_alert_sent_at timestamptz;

comment on column public.attendance_records.late_alert_sent_at is
  'When the branch''s late check-in alert was emailed because of this check-in (BUG-18). One per doctor, branch and month.';
