-- Recording an approved regularisation is an upsert, and Postgres requires
-- the written row to be visible through the SELECT policy as well. Approvers
-- (and named regularisation approvers) could write attendance but not read
-- it, so the final approval failed for anyone without timesheets.view. Found
-- testing the two-person workflow on production.

alter policy attendance_records_select on public.attendance_records
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('timesheets.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
        or (select app.can_decide_regularisation_for(doctor_id))
      )
    )
  );
