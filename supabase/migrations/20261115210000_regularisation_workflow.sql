-- Regularisation (spec section 8): a doctor who missed a check-in submits the
-- times they worked; an Approver approves or rejects.
--
-- Status changes go through these functions only. Before this, a doctor's
-- UPDATE right on their own request let them mark it approved. Recording the
-- approved times in attendance is done by the app, which owns the round-off
-- engine, so approvers also get write access to attendance for doctors at
-- their branches.

create or replace function app.can_decide_regularisation_for(p_doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select app.is_entity_admin())
      or (
        ((select app.is_approver()) or (select app.has_permission('timesheets.manage')))
        and (select app.doctor_in_user_branches(p_doctor_id))
      );
$$;

alter policy regularisation_requests_update on public.regularisation_requests
  using (
    entity_id = (select app.current_entity_id())
    and (select app.can_decide_regularisation_for(doctor_id))
  );

alter policy attendance_records_insert on public.attendance_records
  with check (
    entity_id = (select app.current_entity_id())
    and (
      (doctor_id = (select app.current_doctor_id()) and checkin_mode_used = 'self')
      or (select app.has_permission('timesheets.manage'))
      or (select app.can_decide_regularisation_for(doctor_id))
    )
  );

alter policy attendance_records_update on public.attendance_records
  using (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('timesheets.manage'))
      or (select app.can_decide_regularisation_for(doctor_id))
    )
  );

-- Marks a pending request decided. The caller records attendance first.
create or replace function public.decide_regularisation(p_request_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.regularisation_requests;
begin
  select * into r from public.regularisation_requests
  where id = p_request_id and entity_id = app.current_entity_id() for update;
  if r.id is null then
    raise exception 'That request no longer exists.' using errcode = '22023';
  end if;
  if not app.can_decide_regularisation_for(r.doctor_id) then
    raise exception 'You cannot decide regularisations for this doctor.' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'This request has already been decided.' using errcode = '22023';
  end if;
  update public.regularisation_requests
  set status = case when p_approve then 'approved'::public.request_status else 'rejected'::public.request_status end,
      approver_user_id = app.current_user_id(),
      decided_at = now(),
      decision_note = nullif(btrim(p_note), ''),
      attendance_record_id = case when p_approve
        then (select a.id from public.attendance_records a where a.shift_id = r.shift_id) end
  where id = r.id;
end;
$$;

create or replace function public.withdraw_regularisation(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.regularisation_requests;
begin
  select * into r from public.regularisation_requests
  where id = p_request_id and entity_id = app.current_entity_id() for update;
  if r.id is null then
    raise exception 'That request no longer exists.' using errcode = '22023';
  end if;
  if r.doctor_id is distinct from app.current_doctor_id() and not app.can_decide_regularisation_for(r.doctor_id) then
    raise exception 'You cannot withdraw this request.' using errcode = '42501';
  end if;
  if r.status <> 'pending' then
    raise exception 'Only a pending request can be withdrawn.' using errcode = '22023';
  end if;
  update public.regularisation_requests set status = 'withdrawn' where id = r.id;
end;
$$;

-- Lets the app check before it writes attendance for an approval.
create or replace function public.can_decide_regularisation(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select app.can_decide_regularisation_for(r.doctor_id)
    from public.regularisation_requests r
    where r.id = p_request_id and r.entity_id = app.current_entity_id()
  ), false);
$$;

revoke all on function app.can_decide_regularisation_for(uuid) from public, anon;
revoke all on function public.can_decide_regularisation(uuid) from public, anon;
grant execute on function public.can_decide_regularisation(uuid) to authenticated;
revoke all on function public.decide_regularisation(uuid, boolean, text) from public, anon;
revoke all on function public.withdraw_regularisation(uuid) from public, anon;
grant execute on function app.can_decide_regularisation_for(uuid) to authenticated;
grant execute on function public.decide_regularisation(uuid, boolean, text) to authenticated;
grant execute on function public.withdraw_regularisation(uuid) to authenticated;
