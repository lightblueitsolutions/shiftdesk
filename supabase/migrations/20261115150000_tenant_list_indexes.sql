-- Indexes for tenant-scoped lists (standing rule: every filterable column).
--
-- Two sets. First, every composite tenant foreign key gets an index led by
-- entity_id, matching how RLS filters every query (entity_id = current
-- tenant) and letting Postgres check those keys without a table scan. Second,
-- the list screens get indexes on their actual filters and sort orders.
--
-- The schema has no soft-delete column (rows are deactivated or kept as
-- history), and no client or department column, so the partial
-- "where deleted_at is null" and department forms of the rule do not apply.

-- 1. Tenant foreign keys -------------------------------------------------
create index if not exists attendance_records_branch_fk_idx on public.attendance_records (entity_id, branch_id);
create index if not exists attendance_records_checkin_location_fk_idx on public.attendance_records (in_checkin_location_id);
create index if not exists attendance_records_doctor_fk_idx on public.attendance_records (entity_id, doctor_id);
create index if not exists attendance_records_recorded_by_fk_idx on public.attendance_records (entity_id, recorded_by_user_id);
create index if not exists attendance_records_shift_fk_idx on public.attendance_records (entity_id, shift_id);
create index if not exists audit_logs_actor_fk_idx on public.audit_logs (entity_id, actor_user_id);
create index if not exists branches_late_alert_recipient_fk_idx on public.branches (entity_id, late_alert_recipient_user_id);
create index if not exists branches_manager_fk_idx on public.branches (entity_id, branch_manager_user_id);
create index if not exists doctor_branch_rates_branch_fk_idx on public.doctor_branch_rates (entity_id, branch_id);
create index if not exists doctor_branch_rates_doctor_fk_idx on public.doctor_branch_rates (entity_id, doctor_id);
create index if not exists doctor_branches_branch_fk_idx on public.doctor_branches (entity_id, branch_id);
create index if not exists doctor_branches_doctor_fk_idx on public.doctor_branches (entity_id, doctor_id);
create index if not exists doctor_feedback_branch_fk_idx on public.doctor_feedback (entity_id, branch_id);
create index if not exists doctor_feedback_doctor_fk_idx on public.doctor_feedback (entity_id, doctor_id);
create index if not exists doctor_feedback_shift_fk_idx on public.doctor_feedback (entity_id, shift_id);
create index if not exists doctor_feedback_submitted_by_fk_idx on public.doctor_feedback (entity_id, submitted_by_user_id);
create index if not exists doctor_feedback_visibility_set_by_fk_idx on public.doctor_feedback (entity_id, visibility_set_by_user_id);
create index if not exists doctors_home_branch_fk_idx on public.doctors (entity_id, home_branch_id);
create index if not exists doctors_reporting_manager_fk_idx on public.doctors (entity_id, reporting_manager_user_id);
create index if not exists doctors_user_fk_idx on public.doctors (entity_id, user_id);
create index if not exists entity_onboarding_progress_step_key_fk_idx on public.entity_onboarding_progress (step_key);
create index if not exists entity_onboarding_progress_user_fk_idx on public.entity_onboarding_progress (entity_id, completed_by_user_id);
create index if not exists fee_calculations_branch_fk_idx on public.fee_calculations (entity_id, branch_id);
create index if not exists fee_calculations_doctor_fk_idx on public.fee_calculations (entity_id, doctor_id);
create index if not exists fee_calculations_period_fk_idx on public.fee_calculations (entity_id, wage_period_id);
create index if not exists fee_line_items_calculation_fk_idx on public.fee_line_items (entity_id, fee_calculation_id);
create index if not exists fee_line_items_created_by_fk_idx on public.fee_line_items (entity_id, created_by_user_id);
create index if not exists leave_request_dates_doctor_fk_idx on public.leave_request_dates (entity_id, doctor_id);
create index if not exists leave_request_dates_request_fk_idx on public.leave_request_dates (entity_id, request_id);
create index if not exists leave_request_dates_shift_fk_idx on public.leave_request_dates (entity_id, shift_id);
create index if not exists leave_requests_approver_fk_idx on public.leave_requests (entity_id, approver_user_id);
create index if not exists leave_requests_doctor_fk_idx on public.leave_requests (entity_id, doctor_id);
create index if not exists leave_requests_leave_type_code_fk_idx on public.leave_requests (leave_type_code);
create index if not exists push_subscriptions_user_fk_idx on public.push_subscriptions (entity_id, user_id);
create index if not exists regularisation_requests_approver_fk_idx on public.regularisation_requests (entity_id, approver_user_id);
create index if not exists regularisation_requests_attendance_fk_idx on public.regularisation_requests (entity_id, attendance_record_id);
create index if not exists regularisation_requests_doctor_fk_idx on public.regularisation_requests (entity_id, doctor_id);
create index if not exists regularisation_requests_shift_fk_idx on public.regularisation_requests (entity_id, shift_id);
create index if not exists role_permissions_role_fk_idx on public.role_permissions (entity_id, role_id);
create index if not exists shift_offer_claims_doctor_fk_idx on public.shift_offer_claims (entity_id, doctor_id);
create index if not exists shift_offer_claims_offer_fk_idx on public.shift_offer_claims (entity_id, offer_id);
create index if not exists shift_offers_approver_fk_idx on public.shift_offers (entity_id, approver_user_id);
create index if not exists shift_offers_branch_fk_idx on public.shift_offers (entity_id, branch_id);
create index if not exists shift_offers_posted_by_doctor_fk_idx on public.shift_offers (entity_id, posted_by_doctor_id);
create index if not exists shift_offers_posted_by_user_fk_idx on public.shift_offers (entity_id, posted_by_user_id);
create index if not exists shift_offers_shift_fk_idx on public.shift_offers (entity_id, shift_id);
create index if not exists shift_swap_requests_approver_fk_idx on public.shift_swap_requests (entity_id, approver_user_id);
create index if not exists shift_swap_requests_counterparty_fk_idx on public.shift_swap_requests (entity_id, counterparty_doctor_id);
create index if not exists shift_swap_requests_counterparty_shift_fk_idx on public.shift_swap_requests (entity_id, counterparty_shift_id);
create index if not exists shift_swap_requests_requester_fk_idx on public.shift_swap_requests (entity_id, requester_doctor_id);
create index if not exists shift_swap_requests_requester_shift_fk_idx on public.shift_swap_requests (entity_id, requester_shift_id);
create index if not exists shift_template_days_branch_fk_idx on public.shift_template_days (entity_id, branch_id);
create index if not exists shift_template_days_template_fk_idx on public.shift_template_days (entity_id, template_id);
create index if not exists shift_templates_doctor_fk_idx on public.shift_templates (entity_id, doctor_id);
create index if not exists shifts_branch_fk_idx on public.shifts (entity_id, branch_id);
create index if not exists shifts_created_by_fk_idx on public.shifts (entity_id, created_by_user_id);
create index if not exists shifts_doctor_fk_idx on public.shifts (entity_id, doctor_id);
create index if not exists shifts_template_day_fk_idx on public.shifts (entity_id, template_day_id);
create index if not exists user_branches_branch_fk_idx on public.user_branches (entity_id, branch_id);
create index if not exists user_branches_user_fk_idx on public.user_branches (entity_id, user_id);
create index if not exists users_role_fk_idx on public.users (entity_id, role_id);
create index if not exists wage_periods_branch_fk_idx on public.wage_periods (entity_id, branch_id);
create index if not exists wage_periods_generated_by_fk_idx on public.wage_periods (entity_id, generated_by_user_id);
create index if not exists wage_periods_locked_by_fk_idx on public.wage_periods (entity_id, locked_by_user_id);
create index if not exists wage_periods_reopened_by_fk_idx on public.wage_periods (entity_id, reopened_by_user_id);

-- 2. List screens: their filters and sort orders --------------------------
-- Roster week and timesheet day across all of a tenant's branches.
create index if not exists shifts_entity_date_idx on public.shifts (entity_id, shift_date);
-- Attendance reports by date.
create index if not exists attendance_records_entity_date_idx on public.attendance_records (entity_id, work_date);
-- Doctors list: category tab, alphabetical.
create index if not exists doctors_entity_category_name_idx on public.doctors (entity_id, category_code, full_name);
-- Request inboxes: by status, newest first.
create index if not exists leave_requests_entity_status_created_idx on public.leave_requests (entity_id, status, created_at desc);
create index if not exists regularisation_requests_entity_status_created_idx on public.regularisation_requests (entity_id, status, created_at desc);
create index if not exists shift_swap_requests_entity_status_created_idx on public.shift_swap_requests (entity_id, status, created_at desc);
create index if not exists shift_offers_branch_status_created_idx on public.shift_offers (branch_id, status, created_at desc);
-- Complaints & Reviews: by kind, newest first.
create index if not exists doctor_feedback_entity_kind_created_idx on public.doctor_feedback (entity_id, kind, created_at desc);
-- Wage periods per tenant, newest month first.
create index if not exists wage_periods_entity_month_idx on public.wage_periods (entity_id, period_month desc);
