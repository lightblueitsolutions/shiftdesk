-- ShiftDesk — Foundation
--
-- Private schema for security-definer helper functions, shared extensions, and
-- every enum type the schema uses.
--
-- The `app` schema is deliberately NOT exposed through the Supabase API. RLS
-- policies call into it, so anything readable there would otherwise be a way
-- around tenant isolation.

create schema if not exists app;

revoke all on schema app from public;
revoke all on schema app from anon, authenticated;
grant usage on schema app to authenticated, service_role;

create extension if not exists citext with schema extensions;
create extension if not exists moddatetime with schema extensions;


-- ---------------------------------------------------------------------------
-- Commercial / tenancy
-- ---------------------------------------------------------------------------

-- Spec §15. Branch caps are enforced in application logic, not the type.
create type subscription_tier as enum ('desk', 'ward', 'campus', 'enterprise');

-- Spec §15. Transitions are driven manually by the platform admin because
-- billing itself is manual in V1.
create type subscription_status as enum ('active', 'grace', 'suspended', 'cancelled');

-- Spec §7. Who may post a shift offer, chosen per Entity.
create type offer_initiator_mode as enum ('doctor_only', 'staff_only', 'both');


-- ---------------------------------------------------------------------------
-- Doctors
-- ---------------------------------------------------------------------------

-- Spec §5. On-call availability window used by the two-list backfill view.
create type availability_window as enum ('morning', 'evening', 'both');

-- Spec §8. A doctor is on exactly one mode, never both.
create type checkin_mode as enum ('self', 'counter');


-- ---------------------------------------------------------------------------
-- Scheduling
-- ---------------------------------------------------------------------------

-- Spec §6. V1 generates `weekly` only; the rest exist so adding them later is
-- a code change rather than a migration against live roster data.
create type recurrence_type as enum ('weekly', 'bi_weekly', 'monthly_dates', 'rotating');

-- Spec §6. Where a roster row came from, so a template regeneration knows what
-- it is allowed to overwrite.
create type shift_source as enum ('template', 'override', 'one_off', 'swap', 'offer', 'backfill');

-- Spec §6. `weekly_off` is the recurring template day; `off_day` is any other
-- unscheduled day. Reported separately.
create type day_type as enum ('working', 'weekly_off', 'off_day', 'leave');

-- Spec §6. Draft changes are invisible to doctors until published.
create type publish_status as enum ('draft', 'published');


-- ---------------------------------------------------------------------------
-- Attendance
-- ---------------------------------------------------------------------------

-- Spec §8. Two independent band sets, anchored to the scheduled shift time.
create type round_off_kind as enum ('checkin', 'checkout');

-- Spec §8. `within_grace` never consumes waiver quota; `waived` does, and still
-- counts as a late instance.
create type late_treatment as enum ('not_late', 'within_grace', 'waived', 'deducted');

create type attendance_status as enum (
  'scheduled',    -- roster row exists, no check-in yet
  'present',
  'missed',       -- no check-in; unpaid until regularised
  'regularised',  -- paid on doctor-submitted times
  'on_leave',
  'unpaid'
);


-- ---------------------------------------------------------------------------
-- Requests
-- ---------------------------------------------------------------------------

-- Leave and regularisation requests.
create type request_status as enum ('pending', 'approved', 'rejected', 'withdrawn', 'expired');

-- Spec §7. Swap carries two independent approval gates, so it needs its own
-- lifecycle rather than the generic one above.
create type swap_status as enum (
  'pending_counterparty',
  'pending_approver',
  'approved',
  'rejected',
  'withdrawn',
  'expired'
);

create type offer_status as enum ('open', 'claimed', 'confirmed', 'withdrawn', 'expired');

-- Spec §7. First valid claim wins, so losing claims are retained for audit.
create type claim_status as enum ('pending', 'won', 'lost', 'withdrawn');


-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------

-- Spec §9. Generating the monthly report locks the period.
create type wage_period_status as enum ('open', 'locked');

create type fee_line_kind as enum ('earning', 'deduction');


-- ---------------------------------------------------------------------------
-- Governance
-- ---------------------------------------------------------------------------

-- Spec §12. Reviews are visible to the doctor by default, complaints are not.
create type feedback_kind as enum ('complaint', 'review');

create type audit_action as enum ('insert', 'update', 'delete');
