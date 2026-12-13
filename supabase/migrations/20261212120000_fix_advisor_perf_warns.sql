-- Merge duplicate SELECT-applicable permissive policies (select + write-ALL)
-- into one SELECT policy per table, and split the write ALL policy into
-- INSERT/UPDATE/DELETE policies so SELECT is only ever evaluated once.
-- This is a performance-only change: no USING/WITH CHECK condition logic is
-- altered, only regrouped by command. See docs/security-review.md note in PR.

-- branch_approval_rules
DROP POLICY IF EXISTS "branch_approval_rules_select" ON public.branch_approval_rules;
DROP POLICY IF EXISTS "branch_approval_rules_write" ON public.branch_approval_rules;

CREATE POLICY "branch_approval_rules_select" ON public.branch_approval_rules
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR (entity_id = ( SELECT app.current_entity_id() AS current_entity_id))))
    OR
    (((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.entity.manage'::text) AS has_permission))))
  );

CREATE POLICY "branch_approval_rules_insert" ON public.branch_approval_rules
  FOR INSERT TO authenticated
  WITH CHECK (
    ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.entity.manage'::text) AS has_permission)))
  );

CREATE POLICY "branch_approval_rules_update" ON public.branch_approval_rules
  FOR UPDATE TO authenticated
  USING (
    ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.entity.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.entity.manage'::text) AS has_permission)))
  );

CREATE POLICY "branch_approval_rules_delete" ON public.branch_approval_rules
  FOR DELETE TO authenticated
  USING (
    ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.entity.manage'::text) AS has_permission)))
  );

-- branch_checkin_locations
DROP POLICY IF EXISTS "branch_checkin_locations_select" ON public.branch_checkin_locations;
DROP POLICY IF EXISTS "branch_checkin_locations_write" ON public.branch_checkin_locations;

CREATE POLICY "branch_checkin_locations_select" ON public.branch_checkin_locations
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.can_access_branch(branch_checkin_locations.branch_id) AS can_access_branch))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission))))
  );

CREATE POLICY "branch_checkin_locations_insert" ON public.branch_checkin_locations
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  );

CREATE POLICY "branch_checkin_locations_update" ON public.branch_checkin_locations
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  );

CREATE POLICY "branch_checkin_locations_delete" ON public.branch_checkin_locations
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  );

-- branches
DROP POLICY IF EXISTS "branches_select" ON public.branches;
DROP POLICY IF EXISTS "branches_write" ON public.branches;

CREATE POLICY "branches_select" ON public.branches
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR (id = ANY (( SELECT app.user_branch_ids() AS user_branch_ids)::uuid[])) OR (id = ANY (( SELECT app.current_doctor_branch_ids() AS current_doctor_branch_ids)::uuid[])) OR ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission))))
  );

CREATE POLICY "branches_insert" ON public.branches
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  );

CREATE POLICY "branches_update" ON public.branches
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  );

CREATE POLICY "branches_delete" ON public.branches
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('branches.manage'::text) AS has_permission)))
  );

-- channel_templates
DROP POLICY IF EXISTS "channel_templates_select" ON public.channel_templates;
DROP POLICY IF EXISTS "channel_templates_write" ON public.channel_templates;

CREATE POLICY "channel_templates_select" ON public.channel_templates
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('templates.view'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

CREATE POLICY "channel_templates_insert" ON public.channel_templates
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  );

CREATE POLICY "channel_templates_update" ON public.channel_templates
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  );

CREATE POLICY "channel_templates_delete" ON public.channel_templates
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  );

-- doctor_branch_rates
DROP POLICY IF EXISTS "doctor_branch_rates_select" ON public.doctor_branch_rates;
DROP POLICY IF EXISTS "doctor_branch_rates_write" ON public.doctor_branch_rates;

CREATE POLICY "doctor_branch_rates_select" ON public.doctor_branch_rates
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR ((( SELECT app.has_permission('wage.view'::text) AS has_permission) OR ( SELECT app.has_permission('wage.view_shift_pay'::text) AS has_permission)) AND (branch_id = ANY (( SELECT app.user_branch_ids() AS user_branch_ids)::uuid[])))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission))))
  );

CREATE POLICY "doctor_branch_rates_insert" ON public.doctor_branch_rates
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "doctor_branch_rates_update" ON public.doctor_branch_rates
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "doctor_branch_rates_delete" ON public.doctor_branch_rates
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  );

-- doctor_branches
DROP POLICY IF EXISTS "doctor_branches_select" ON public.doctor_branches;
DROP POLICY IF EXISTS "doctor_branches_write" ON public.doctor_branches;

CREATE POLICY "doctor_branches_select" ON public.doctor_branches
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR (( SELECT app.has_permission('doctors.view'::text) AS has_permission) AND (branch_id = ANY (( SELECT app.user_branch_ids() AS user_branch_ids)::uuid[])))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = doctor_branches.doctor_id) AND (d.category_code = 'on_call'::text)))))) AND app.can_access_branch(branch_id))))
  );

CREATE POLICY "doctor_branches_insert" ON public.doctor_branches
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = doctor_branches.doctor_id) AND (d.category_code = 'on_call'::text)))))) AND app.can_access_branch(branch_id)))
  );

CREATE POLICY "doctor_branches_update" ON public.doctor_branches
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = doctor_branches.doctor_id) AND (d.category_code = 'on_call'::text)))))) AND app.can_access_branch(branch_id)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = doctor_branches.doctor_id) AND (d.category_code = 'on_call'::text)))))) AND app.can_access_branch(branch_id)))
  );

CREATE POLICY "doctor_branches_delete" ON public.doctor_branches
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = doctor_branches.doctor_id) AND (d.category_code = 'on_call'::text)))))) AND app.can_access_branch(branch_id)))
  );

-- doctor_categories
DROP POLICY IF EXISTS "doctor_categories_read" ON public.doctor_categories;
DROP POLICY IF EXISTS "doctor_categories_write" ON public.doctor_categories;

CREATE POLICY "doctor_categories_select" ON public.doctor_categories
  FOR SELECT TO authenticated
  USING (
    (true)
    OR
    (( SELECT app.is_platform_admin() AS is_platform_admin))
  );

CREATE POLICY "doctor_categories_insert" ON public.doctor_categories
  FOR INSERT TO authenticated
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "doctor_categories_update" ON public.doctor_categories
  FOR UPDATE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  )
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "doctor_categories_delete" ON public.doctor_categories
  FOR DELETE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

-- doctors
DROP POLICY IF EXISTS "doctors_select" ON public.doctors;
DROP POLICY IF EXISTS "doctors_write" ON public.doctors;

CREATE POLICY "doctors_select" ON public.doctors
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((id = ( SELECT app.current_doctor_id() AS current_doctor_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR (( SELECT app.has_permission('doctors.view'::text) AS has_permission) AND ( SELECT app.doctor_in_user_branches(doctors.id) AS doctor_in_user_branches)) OR ( SELECT app.is_rule_approver_for('leave'::text, doctors.id) AS is_rule_approver_for) OR ( SELECT app.is_rule_approver_for('regularisation'::text, doctors.id) AS is_rule_approver_for)))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (category_code = 'on_call'::text))) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR app.doctor_in_user_branches(id) OR ((home_branch_id IS NOT NULL) AND app.can_access_branch(home_branch_id))))))
  );

CREATE POLICY "doctors_insert" ON public.doctors
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (category_code = 'on_call'::text))) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR app.doctor_in_user_branches(id) OR (home_branch_id IS NULL) OR app.can_access_branch(home_branch_id))))
  );

CREATE POLICY "doctors_update" ON public.doctors
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (category_code = 'on_call'::text))) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR app.doctor_in_user_branches(id) OR ((home_branch_id IS NOT NULL) AND app.can_access_branch(home_branch_id)))))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (category_code = 'on_call'::text))) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR app.doctor_in_user_branches(id) OR (home_branch_id IS NULL) OR app.can_access_branch(home_branch_id))))
  );

CREATE POLICY "doctors_delete" ON public.doctors
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('doctors.manage'::text) AS has_permission) OR (( SELECT app.has_permission('doctors.manage_oncall'::text) AS has_permission) AND (category_code = 'on_call'::text))) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR app.doctor_in_user_branches(id) OR ((home_branch_id IS NOT NULL) AND app.can_access_branch(home_branch_id)))))
  );

-- entity_onboarding_progress
DROP POLICY IF EXISTS "entity_onboarding_progress_select" ON public.entity_onboarding_progress;
DROP POLICY IF EXISTS "entity_onboarding_progress_write" ON public.entity_onboarding_progress;

CREATE POLICY "entity_onboarding_progress_select" ON public.entity_onboarding_progress
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR (entity_id = ( SELECT app.current_entity_id() AS current_entity_id))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission)))))
  );

CREATE POLICY "entity_onboarding_progress_insert" ON public.entity_onboarding_progress
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission))))
  );

CREATE POLICY "entity_onboarding_progress_update" ON public.entity_onboarding_progress
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission))))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission))))
  );

CREATE POLICY "entity_onboarding_progress_delete" ON public.entity_onboarding_progress
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission))))
  );

-- fee_calculations
DROP POLICY IF EXISTS "fee_calculations_select" ON public.fee_calculations;
DROP POLICY IF EXISTS "fee_calculations_write" ON public.fee_calculations;

CREATE POLICY "fee_calculations_select" ON public.fee_calculations
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR (( SELECT app.has_permission('wage.view'::text) AS has_permission) AND (branch_id = ANY (( SELECT app.user_branch_ids() AS user_branch_ids)::uuid[])))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission))))
  );

CREATE POLICY "fee_calculations_insert" ON public.fee_calculations
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "fee_calculations_update" ON public.fee_calculations
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "fee_calculations_delete" ON public.fee_calculations
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

-- fee_line_items
DROP POLICY IF EXISTS "fee_line_items_select" ON public.fee_line_items;
DROP POLICY IF EXISTS "fee_line_items_write" ON public.fee_line_items;

CREATE POLICY "fee_line_items_select" ON public.fee_line_items
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('wage.view'::text) AS has_permission) OR (EXISTS ( SELECT 1 FROM fee_calculations fc WHERE ((fc.id = fee_line_items.fee_calculation_id) AND (fc.doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)))))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission))))
  );

CREATE POLICY "fee_line_items_insert" ON public.fee_line_items
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "fee_line_items_update" ON public.fee_line_items
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "fee_line_items_delete" ON public.fee_line_items
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

-- incentive_types
DROP POLICY IF EXISTS "incentive_types_select" ON public.incentive_types;
DROP POLICY IF EXISTS "incentive_types_write" ON public.incentive_types;

CREATE POLICY "incentive_types_select" ON public.incentive_types
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR (entity_id = ( SELECT app.current_entity_id() AS current_entity_id))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission))))
  );

CREATE POLICY "incentive_types_insert" ON public.incentive_types
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "incentive_types_update" ON public.incentive_types
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "incentive_types_delete" ON public.incentive_types
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.wage.manage'::text) AS has_permission)))
  );

-- leave_request_dates
DROP POLICY IF EXISTS "leave_request_dates_select" ON public.leave_request_dates;
DROP POLICY IF EXISTS "leave_request_dates_write" ON public.leave_request_dates;

CREATE POLICY "leave_request_dates_select" ON public.leave_request_dates
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.is_approver() AS is_approver) OR (( SELECT app.has_permission('leave.view'::text) AS has_permission) AND ( SELECT app.doctor_in_user_branches(leave_request_dates.doctor_id) AS doctor_in_user_branches)) OR ( SELECT app.is_rule_approver_for('leave'::text, leave_request_dates.doctor_id) AS is_rule_approver_for)))))
    OR
    (false)
  );

CREATE POLICY "leave_request_dates_insert" ON public.leave_request_dates
  FOR INSERT TO authenticated
  WITH CHECK (
    false
  );

CREATE POLICY "leave_request_dates_update" ON public.leave_request_dates
  FOR UPDATE TO authenticated
  USING (
    false
  )
  WITH CHECK (
    false
  );

CREATE POLICY "leave_request_dates_delete" ON public.leave_request_dates
  FOR DELETE TO authenticated
  USING (
    false
  );

-- leave_types
DROP POLICY IF EXISTS "leave_types_read" ON public.leave_types;
DROP POLICY IF EXISTS "leave_types_write" ON public.leave_types;

CREATE POLICY "leave_types_select" ON public.leave_types
  FOR SELECT TO authenticated
  USING (
    (true)
    OR
    (( SELECT app.is_platform_admin() AS is_platform_admin))
  );

CREATE POLICY "leave_types_insert" ON public.leave_types
  FOR INSERT TO authenticated
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "leave_types_update" ON public.leave_types
  FOR UPDATE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  )
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "leave_types_delete" ON public.leave_types
  FOR DELETE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

-- message_channel_settings
DROP POLICY IF EXISTS "message_channel_settings_select" ON public.message_channel_settings;
DROP POLICY IF EXISTS "message_channel_settings_write" ON public.message_channel_settings;

CREATE POLICY "message_channel_settings_select" ON public.message_channel_settings
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('templates.view'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

CREATE POLICY "message_channel_settings_insert" ON public.message_channel_settings
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  );

CREATE POLICY "message_channel_settings_update" ON public.message_channel_settings
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  );

CREATE POLICY "message_channel_settings_delete" ON public.message_channel_settings
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))
  );

-- message_templates
DROP POLICY IF EXISTS "message_templates_select" ON public.message_templates;
DROP POLICY IF EXISTS "message_templates_write" ON public.message_templates;

CREATE POLICY "message_templates_select" ON public.message_templates
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR (entity_id = ( SELECT app.current_entity_id() AS current_entity_id))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))))
  );

CREATE POLICY "message_templates_insert" ON public.message_templates
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

CREATE POLICY "message_templates_update" ON public.message_templates
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

CREATE POLICY "message_templates_delete" ON public.message_templates
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

-- notification_rules
DROP POLICY IF EXISTS "notification_rules_select" ON public.notification_rules;
DROP POLICY IF EXISTS "notification_rules_write" ON public.notification_rules;

CREATE POLICY "notification_rules_select" ON public.notification_rules
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR (entity_id = ( SELECT app.current_entity_id() AS current_entity_id))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission)))))
  );

CREATE POLICY "notification_rules_insert" ON public.notification_rules
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

CREATE POLICY "notification_rules_update" ON public.notification_rules
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

CREATE POLICY "notification_rules_delete" ON public.notification_rules
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.has_permission('settings.organisation.manage'::text) AS has_permission) OR ( SELECT app.has_permission('templates.manage'::text) AS has_permission))))
  );

-- onboarding_steps
DROP POLICY IF EXISTS "onboarding_steps_read" ON public.onboarding_steps;
DROP POLICY IF EXISTS "onboarding_steps_write" ON public.onboarding_steps;

CREATE POLICY "onboarding_steps_select" ON public.onboarding_steps
  FOR SELECT TO authenticated
  USING (
    (true)
    OR
    (( SELECT app.is_platform_admin() AS is_platform_admin))
  );

CREATE POLICY "onboarding_steps_insert" ON public.onboarding_steps
  FOR INSERT TO authenticated
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "onboarding_steps_update" ON public.onboarding_steps
  FOR UPDATE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  )
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "onboarding_steps_delete" ON public.onboarding_steps
  FOR DELETE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

-- permissions
DROP POLICY IF EXISTS "permissions_read" ON public.permissions;
DROP POLICY IF EXISTS "permissions_write" ON public.permissions;

CREATE POLICY "permissions_select" ON public.permissions
  FOR SELECT TO authenticated
  USING (
    (true)
    OR
    (( SELECT app.is_platform_admin() AS is_platform_admin))
  );

CREATE POLICY "permissions_insert" ON public.permissions
  FOR INSERT TO authenticated
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "permissions_update" ON public.permissions
  FOR UPDATE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  )
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "permissions_delete" ON public.permissions
  FOR DELETE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

-- platform_admins
DROP POLICY IF EXISTS "platform_admins_read" ON public.platform_admins;
DROP POLICY IF EXISTS "platform_admins_write" ON public.platform_admins;

CREATE POLICY "platform_admins_select" ON public.platform_admins
  FOR SELECT TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin))
    OR
    (( SELECT app.is_platform_admin() AS is_platform_admin))
  );

CREATE POLICY "platform_admins_insert" ON public.platform_admins
  FOR INSERT TO authenticated
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "platform_admins_update" ON public.platform_admins
  FOR UPDATE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  )
  WITH CHECK (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

CREATE POLICY "platform_admins_delete" ON public.platform_admins
  FOR DELETE TO authenticated
  USING (
    ( SELECT app.is_platform_admin() AS is_platform_admin)
  );

-- role_permissions
DROP POLICY IF EXISTS "role_permissions_select" ON public.role_permissions;
DROP POLICY IF EXISTS "role_permissions_write" ON public.role_permissions;

CREATE POLICY "role_permissions_select" ON public.role_permissions
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR (entity_id = ( SELECT app.current_entity_id() AS current_entity_id))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission))))
  );

CREATE POLICY "role_permissions_insert" ON public.role_permissions
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  );

CREATE POLICY "role_permissions_update" ON public.role_permissions
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  );

CREATE POLICY "role_permissions_delete" ON public.role_permissions
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  );

-- roles
DROP POLICY IF EXISTS "roles_select" ON public.roles;
DROP POLICY IF EXISTS "roles_write" ON public.roles;

CREATE POLICY "roles_select" ON public.roles
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR (entity_id = ( SELECT app.current_entity_id() AS current_entity_id))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission))))
  );

CREATE POLICY "roles_insert" ON public.roles
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  );

CREATE POLICY "roles_update" ON public.roles
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  );

CREATE POLICY "roles_delete" ON public.roles
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('roles.manage'::text) AS has_permission)))
  );

-- round_off_bands
DROP POLICY IF EXISTS "round_off_bands_select" ON public.round_off_bands;
DROP POLICY IF EXISTS "round_off_bands_write" ON public.round_off_bands;

CREATE POLICY "round_off_bands_select" ON public.round_off_bands
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.can_access_branch(round_off_bands.branch_id) AS can_access_branch))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.shift.manage'::text) AS has_permission))))
  );

CREATE POLICY "round_off_bands_insert" ON public.round_off_bands
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.shift.manage'::text) AS has_permission)))
  );

CREATE POLICY "round_off_bands_update" ON public.round_off_bands
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.shift.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.shift.manage'::text) AS has_permission)))
  );

CREATE POLICY "round_off_bands_delete" ON public.round_off_bands
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('settings.shift.manage'::text) AS has_permission)))
  );

-- shift_presets
DROP POLICY IF EXISTS "shift_presets_select" ON public.shift_presets;
DROP POLICY IF EXISTS "shift_presets_write" ON public.shift_presets;

CREATE POLICY "shift_presets_select" ON public.shift_presets
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('schedule.view'::text) AS has_permission)))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))))
  );

CREATE POLICY "shift_presets_insert" ON public.shift_presets
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('schedule.manage'::text) AS has_permission))))
  );

CREATE POLICY "shift_presets_update" ON public.shift_presets
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('schedule.manage'::text) AS has_permission))))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('schedule.manage'::text) AS has_permission))))
  );

CREATE POLICY "shift_presets_delete" ON public.shift_presets
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('schedule.manage'::text) AS has_permission))))
  );

-- shift_template_days
DROP POLICY IF EXISTS "shift_template_days_select" ON public.shift_template_days;
DROP POLICY IF EXISTS "shift_template_days_write" ON public.shift_template_days;

CREATE POLICY "shift_template_days_select" ON public.shift_template_days
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('schedule.view'::text) AS has_permission) OR (EXISTS ( SELECT 1 FROM shift_templates st WHERE ((st.id = shift_template_days.template_id) AND (st.doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)))))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission))))
  );

CREATE POLICY "shift_template_days_insert" ON public.shift_template_days
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  );

CREATE POLICY "shift_template_days_update" ON public.shift_template_days
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  );

CREATE POLICY "shift_template_days_delete" ON public.shift_template_days
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  );

-- shift_templates
DROP POLICY IF EXISTS "shift_templates_select" ON public.shift_templates;
DROP POLICY IF EXISTS "shift_templates_write" ON public.shift_templates;

CREATE POLICY "shift_templates_select" ON public.shift_templates
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR (( SELECT app.has_permission('schedule.view'::text) AS has_permission) AND ( SELECT app.doctor_in_user_branches(shift_templates.doctor_id) AS doctor_in_user_branches))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission))))
  );

CREATE POLICY "shift_templates_insert" ON public.shift_templates
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  );

CREATE POLICY "shift_templates_update" ON public.shift_templates
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  );

CREATE POLICY "shift_templates_delete" ON public.shift_templates
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission)))
  );

-- shifts
DROP POLICY IF EXISTS "shifts_select" ON public.shifts;
DROP POLICY IF EXISTS "shifts_write" ON public.shifts;

CREATE POLICY "shifts_select" ON public.shifts
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (((doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)) AND (publish_status = 'published'::publish_status)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.is_approver() AS is_approver) OR (( SELECT app.has_permission('schedule.view'::text) AS has_permission) AND (branch_id = ANY (( SELECT app.user_branch_ids() AS user_branch_ids)::uuid[]))) OR (( SELECT app.has_permission('schedule.view'::text) AS has_permission) AND (branch_id IS NULL) AND ( SELECT app.doctor_in_user_branches(shifts.doctor_id) AS doctor_in_user_branches))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission) AND app.can_write_shift_scope(branch_id, doctor_id) AND ((publish_status <> 'published'::publish_status) OR ( SELECT app.has_permission('schedule.edit_published'::text) AS has_permission) OR (( SELECT app.has_permission('schedule.edit_published_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = shifts.doctor_id) AND (d.category_code = 'on_call'::text)))))))))
  );

CREATE POLICY "shifts_insert" ON public.shifts
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission) AND app.can_write_shift_scope(branch_id, doctor_id) AND ((publish_status <> 'published'::publish_status) OR ( SELECT app.has_permission('schedule.publish'::text) AS has_permission) OR ( SELECT app.has_permission('schedule.edit_published'::text) AS has_permission) OR (( SELECT app.has_permission('schedule.edit_published_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = shifts.doctor_id) AND (d.category_code = 'on_call'::text))))))))
  );

CREATE POLICY "shifts_update" ON public.shifts
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission) AND app.can_write_shift_scope(branch_id, doctor_id) AND ((publish_status <> 'published'::publish_status) OR ( SELECT app.has_permission('schedule.edit_published'::text) AS has_permission) OR (( SELECT app.has_permission('schedule.edit_published_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = shifts.doctor_id) AND (d.category_code = 'on_call'::text))))))))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission) AND app.can_write_shift_scope(branch_id, doctor_id) AND ((publish_status <> 'published'::publish_status) OR ( SELECT app.has_permission('schedule.publish'::text) AS has_permission) OR ( SELECT app.has_permission('schedule.edit_published'::text) AS has_permission) OR (( SELECT app.has_permission('schedule.edit_published_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = shifts.doctor_id) AND (d.category_code = 'on_call'::text))))))))
  );

CREATE POLICY "shifts_delete" ON public.shifts
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('schedule.manage'::text) AS has_permission) AND app.can_write_shift_scope(branch_id, doctor_id) AND ((publish_status <> 'published'::publish_status) OR ( SELECT app.has_permission('schedule.edit_published'::text) AS has_permission) OR (( SELECT app.has_permission('schedule.edit_published_oncall'::text) AS has_permission) AND (EXISTS ( SELECT 1 FROM doctors d WHERE ((d.id = shifts.doctor_id) AND (d.category_code = 'on_call'::text))))))))
  );

-- user_branches
DROP POLICY IF EXISTS "user_branches_select" ON public.user_branches;
DROP POLICY IF EXISTS "user_branches_write" ON public.user_branches;

CREATE POLICY "user_branches_select" ON public.user_branches
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((user_id = ( SELECT app.current_user_id() AS current_user_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('users.view'::text) AS has_permission)))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ((user_id <> ( SELECT app.current_user_id() AS current_user_id)) AND ( SELECT app.can_access_branch(user_branches.branch_id) AS can_access_branch) AND ( SELECT app.user_within_caller(user_branches.user_id) AS user_within_caller))))))
  );

CREATE POLICY "user_branches_insert" ON public.user_branches
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ((user_id <> ( SELECT app.current_user_id() AS current_user_id)) AND ( SELECT app.can_access_branch(user_branches.branch_id) AS can_access_branch) AND ( SELECT app.user_within_caller(user_branches.user_id) AS user_within_caller)))))
  );

CREATE POLICY "user_branches_update" ON public.user_branches
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ((user_id <> ( SELECT app.current_user_id() AS current_user_id)) AND ( SELECT app.can_access_branch(user_branches.branch_id) AS can_access_branch) AND ( SELECT app.user_within_caller(user_branches.user_id) AS user_within_caller)))))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ((user_id <> ( SELECT app.current_user_id() AS current_user_id)) AND ( SELECT app.can_access_branch(user_branches.branch_id) AS can_access_branch) AND ( SELECT app.user_within_caller(user_branches.user_id) AS user_within_caller)))))
  );

CREATE POLICY "user_branches_delete" ON public.user_branches
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR ((user_id <> ( SELECT app.current_user_id() AS current_user_id)) AND ( SELECT app.can_access_branch(user_branches.branch_id) AS can_access_branch) AND ( SELECT app.user_within_caller(user_branches.user_id) AS user_within_caller)))))
  );

-- users
DROP POLICY IF EXISTS "users_select" ON public.users;
DROP POLICY IF EXISTS "users_write" ON public.users;

CREATE POLICY "users_select" ON public.users
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ((id = ( SELECT app.current_user_id() AS current_user_id)) OR ( SELECT app.is_entity_admin() AS is_entity_admin) OR ( SELECT app.has_permission('users.manage'::text) AS has_permission) OR (( SELECT app.has_permission('users.view'::text) AS has_permission) AND app.user_shares_branch(id))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission))))
  );

CREATE POLICY "users_insert" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission)))
  );

CREATE POLICY "users_update" ON public.users
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission)))
  );

CREATE POLICY "users_delete" ON public.users
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('users.manage'::text) AS has_permission)))
  );

-- wage_periods
DROP POLICY IF EXISTS "wage_periods_select" ON public.wage_periods;
DROP POLICY IF EXISTS "wage_periods_write" ON public.wage_periods;

CREATE POLICY "wage_periods_select" ON public.wage_periods
  FOR SELECT TO authenticated
  USING (
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND (( SELECT app.is_entity_admin() AS is_entity_admin) OR (( SELECT app.has_permission('wage.view'::text) AS has_permission) AND (branch_id = ANY (( SELECT app.user_branch_ids() AS user_branch_ids)::uuid[]))) OR (EXISTS ( SELECT 1 FROM fee_calculations fc WHERE ((fc.wage_period_id = wage_periods.id) AND (fc.doctor_id = ( SELECT app.current_doctor_id() AS current_doctor_id)))))))))
    OR
    ((( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission))))
  );

CREATE POLICY "wage_periods_insert" ON public.wage_periods
  FOR INSERT TO authenticated
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "wage_periods_update" ON public.wage_periods
  FOR UPDATE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  )
  WITH CHECK (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

CREATE POLICY "wage_periods_delete" ON public.wage_periods
  FOR DELETE TO authenticated
  USING (
    (( SELECT app.is_platform_admin() AS is_platform_admin) OR ((entity_id = ( SELECT app.current_entity_id() AS current_entity_id)) AND ( SELECT app.has_permission('wage.manage'::text) AS has_permission)))
  );

-- ---------------------------------------------------------------------------
-- Duplicate index (attendance_records)
-- ---------------------------------------------------------------------------
-- attendance_records_open_checkins_idx and attendance_records_open_past_end_idx
-- are byte-for-byte identical partial indexes on (scheduled_out_at) where
-- actual_in_at is not null and actual_out_at is null. Neither name is
-- referenced directly in application code; both only appear inside migration
-- files. attendance_records_open_checkins_idx is the one created most
-- recently (20261211101000_auto_checkout_actionable_rows.sql), whose own
-- comment calls it "the only definition" the current run_auto_checkout()
-- relies on, and that migration's run_auto_checkout() replacement is the
-- live version of the function. attendance_records_open_past_end_idx is the
-- older, now-vestigial index from 20261126170000_rounding_rules_and_auto_checkout.sql.
-- Keep attendance_records_open_checkins_idx, drop the older duplicate.
--
-- CONCURRENTLY cannot run inside an explicit transaction block. This repo's
-- own migration test runner (scripts/db-test.sh) applies each migration file
-- with a plain `psql -f`, which does not wrap the file in a transaction, so
-- this statement runs fine there. If the production migration path (CI
-- workflow applying via the Supabase CLI) wraps migrations in a transaction,
-- this statement will need to run as a separate non-transactional step --
-- flagged in the PR description for the reviewer to confirm before merging.
DROP INDEX CONCURRENTLY IF EXISTS attendance_records_open_past_end_idx;
