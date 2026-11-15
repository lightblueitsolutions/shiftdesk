-- A doctor's own login reads their fee slips (fee_calculations already allows
-- that), but the slip names its month and whether it is final through
-- wage_periods, which a doctor could not read. They may now read the periods
-- that hold a slip of theirs, and no others.

alter policy wage_periods_select on public.wage_periods
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or ((select app.has_permission('wage.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
        or exists (
          select 1 from public.fee_calculations fc
          where fc.wage_period_id = wage_periods.id
            and fc.doctor_id = (select app.current_doctor_id())
        )
      )
    )
  );
