-- An Approver is an entity-wide designation (spec §4) and decides
-- regularisations, which means reading the shift being regularised and
-- writing its attendance. Without schedule.view they could not read the shift,
-- so an Approver-only login failed at the moment of approval. Approvers now
-- read shifts across the entity, as they already read the requests.

alter policy shifts_select on public.shifts
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (doctor_id = (select app.current_doctor_id())
         and publish_status = 'published')
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('schedule.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
        -- Non-working rows carry no branch, so branch scoping cannot apply;
        -- they are visible to staff who can see the doctor.
        or ((select app.has_permission('schedule.view'))
            and branch_id is null
            and (select app.doctor_in_user_branches(doctor_id)))
      )
    )
  );
