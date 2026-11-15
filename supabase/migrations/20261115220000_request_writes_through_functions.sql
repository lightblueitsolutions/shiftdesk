-- Doctors are about to get their own logins, which makes every RLS write path
-- that names app.current_doctor_id() reachable from a doctor's browser.
--
-- Several of those paths let the doctor write status columns directly: a
-- doctor could have marked their own leave, swap or offer claim 'approved'
-- through the REST API without any approver seeing it. Every legitimate change
-- to these tables already goes through a SECURITY DEFINER function (apply_leave,
-- decide_leave, request_swap, claim_offer and the rest), which runs as the
-- table owner and is not subject to these policies. So the direct write
-- policies are closed, and the functions remain the only way in.
--
-- Attendance is different: the round-off engine lives in the app, so staff
-- write attendance rows directly. A doctor no longer can. Their own check-in
-- and check-out is written by the server after it has checked the shift, the
-- check-in mode and the geofence (src/lib/timesheets/clock-actions.ts).

-- Leave ---------------------------------------------------------------------
alter policy leave_requests_insert on public.leave_requests with check (false);
alter policy leave_requests_update on public.leave_requests using (false) with check (false);
alter policy leave_request_dates_write on public.leave_request_dates using (false) with check (false);

-- Swaps and open shifts -----------------------------------------------------
alter policy shift_swap_requests_insert on public.shift_swap_requests with check (false);
alter policy shift_swap_requests_update on public.shift_swap_requests using (false) with check (false);
alter policy shift_offers_insert on public.shift_offers with check (false);
alter policy shift_offers_update on public.shift_offers using (false) with check (false);
alter policy shift_offer_claims_insert on public.shift_offer_claims with check (false);
alter policy shift_offer_claims_update on public.shift_offer_claims using (false) with check (false);

-- Regularisation ------------------------------------------------------------
-- The request itself is still inserted by the app, but only as a fresh,
-- undecided request. Decisions go through decide_regularisation.
alter policy regularisation_requests_insert on public.regularisation_requests
  with check (
    entity_id = (select app.current_entity_id())
    and status = 'pending'
    and approver_user_id is null
    and decided_at is null
    and attendance_record_id is null
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('timesheets.manage'))
    )
  );
alter policy regularisation_requests_update on public.regularisation_requests using (false) with check (false);

-- Attendance ----------------------------------------------------------------
alter policy attendance_records_insert on public.attendance_records
  with check (
    entity_id = (select app.current_entity_id())
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.can_decide_regularisation_for(doctor_id))
    )
  );

alter policy attendance_records_update on public.attendance_records
  using (
    entity_id = (select app.current_entity_id())
    and (
      (select app.has_permission('timesheets.manage'))
      or (select app.can_decide_regularisation_for(doctor_id))
    )
  );
