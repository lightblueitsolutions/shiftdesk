-- Ibrahim, 10 Dec 2026: let a role add and edit On-Call doctors (who have no
-- login by design, spec §3) without also handing out the right to touch
-- Permanent doctors, which is what "doctors.manage" has always meant.
--
-- This is a scoped alternative to doctors.manage, not an extra tier above
-- it: a role can hold either, or both. doctors.manage still covers both
-- categories unchanged.

insert into permissions (code, module, label, description, sort_order) values
  ('doctors.manage_oncall', 'Doctors', 'Add and edit on-call doctors',
    'Scoped version of "Create and edit doctors" — on-call doctors only. Pair with "View doctors" so the role can see the list.', 24)
on conflict (code) do nothing;

-- Backfill: a role that already has doctors.manage keeps doing everything
-- it could do before (this is a strict subset of doctors.manage), so nobody
-- loses anything, and granting it separately going forward is additive.
insert into role_permissions (entity_id, role_id, permission_code)
select rp.entity_id, rp.role_id, 'doctors.manage_oncall'
from role_permissions rp
where rp.permission_code = 'doctors.manage'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- RLS: doctors.manage_oncall is an independent grant, scoped to category
-- ---------------------------------------------------------------------------
-- Same shape as the timesheets.backdate/timesheets.edit split (migration
-- 20261210080000): the base write policy accepts either permission, and
-- a holder of only the scoped one is further restricted to on_call rows by
-- the policy itself — on update, USING checks the row as it was and WITH
-- CHECK checks the row as it would become, so this also blocks promoting an
-- on-call doctor to permanent (or the reverse) from a scoped-only login.

drop policy doctors_write on doctors;
create policy doctors_write on doctors
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or ((select app.has_permission('doctors.manage_oncall')) and category_code = 'on_call')
      )
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or ((select app.has_permission('doctors.manage_oncall')) and category_code = 'on_call')
      )
    )
  );

drop policy doctor_branches_write on doctor_branches;
create policy doctor_branches_write on doctor_branches
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or (
          (select app.has_permission('doctors.manage_oncall'))
          and exists (
            select 1 from doctors d
            where d.id = doctor_branches.doctor_id and d.category_code = 'on_call'
          )
        )
      )
    )
  )
  with check (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.has_permission('doctors.manage'))
        or (
          (select app.has_permission('doctors.manage_oncall'))
          and exists (
            select 1 from doctors d
            where d.id = doctor_branches.doctor_id and d.category_code = 'on_call'
          )
        )
      )
    )
  );
