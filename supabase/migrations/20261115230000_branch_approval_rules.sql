-- Per-branch approvers for leave and regularisation (Ibrahim, 2026-11-15):
-- "For each branch, you can choose an approver for regularizations and leave
-- approvals ... a one- or two-person workflow approval."
--
-- A rule names the first approver and, for a two-person workflow, a second.
-- With a rule in place only those people decide, in that order; an entity
-- admin can still decide at any stage, as the owner's override. With no rule
-- for a branch, the earlier behaviour stands: any Approver, or anyone holding
-- leave.approve / timesheets.manage at the doctor's branches.
--
-- Which branch a request belongs to:
--   leave           the doctor's Home Branch (leave covers whole days, which
--                   may span branches, and the Home Branch is where they report)
--   regularisation  the branch of the shift being regularised
--
-- Nobody decides their own request, whatever rule or role they hold.

create table branch_approval_rules (
  id                      uuid primary key default gen_random_uuid(),
  entity_id               uuid not null references entities (id) on delete cascade,
  branch_id               uuid not null,
  kind                    text not null,
  first_approver_user_id  uuid not null,
  second_approver_user_id uuid,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint branch_approval_rules_kind_check check (kind in ('leave', 'regularisation')),
  constraint branch_approval_rules_distinct_approvers
    check (second_approver_user_id is distinct from first_approver_user_id),
  constraint branch_approval_rules_id_entity_unique unique (entity_id, id),
  constraint branch_approval_rules_one_per_kind unique (entity_id, branch_id, kind),
  constraint branch_approval_rules_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete cascade,
  constraint branch_approval_rules_first_fkey
    foreign key (entity_id, first_approver_user_id) references users (entity_id, id) on delete cascade,
  constraint branch_approval_rules_second_fkey
    foreign key (entity_id, second_approver_user_id) references users (entity_id, id)
    on delete set null (second_approver_user_id)
);

comment on table branch_approval_rules is
  'Who approves leave and regularisation at a branch, as a one- or two-person workflow. No row means the default approvers.';

-- The unique key above serves (entity_id, branch_id) lookups.
create index branch_approval_rules_branch_kind_idx on branch_approval_rules (branch_id, kind);
create index branch_approval_rules_first_idx on branch_approval_rules (entity_id, first_approver_user_id);
create index branch_approval_rules_second_idx on branch_approval_rules (entity_id, second_approver_user_id)
  where second_approver_user_id is not null;

create trigger set_updated_at before update on branch_approval_rules
  for each row execute function extensions.moddatetime (updated_at);
create trigger audit_row after insert or update or delete on branch_approval_rules
  for each row execute function app.audit_row();

alter table branch_approval_rules enable row level security;

create policy branch_approval_rules_select on branch_approval_rules
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or entity_id = (select app.current_entity_id())
  );

create policy branch_approval_rules_write on branch_approval_rules
  for all to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and ((select app.is_entity_admin()) or (select app.has_permission('settings.entity.manage')))
  )
  with check (
    entity_id = (select app.current_entity_id())
    and ((select app.is_entity_admin()) or (select app.has_permission('settings.entity.manage')))
  );


-- First-stage approval on the requests -----------------------------------------
-- Status stays 'pending' until the final approver acts; these record who
-- cleared the first stage, and when.

alter table leave_requests
  add column first_approver_user_id uuid,
  add column first_approved_at timestamptz,
  add constraint leave_requests_first_approver_fkey
    foreign key (entity_id, first_approver_user_id) references users (entity_id, id)
    on delete set null (first_approver_user_id);

alter table regularisation_requests
  add column first_approver_user_id uuid,
  add column first_approved_at timestamptz,
  add constraint regularisation_requests_first_approver_fkey
    foreign key (entity_id, first_approver_user_id) references users (entity_id, id)
    on delete set null (first_approver_user_id);

create index leave_requests_first_approver_idx on leave_requests (entity_id, first_approver_user_id)
  where first_approver_user_id is not null;
create index regularisation_requests_first_approver_idx on regularisation_requests (entity_id, first_approver_user_id)
  where first_approver_user_id is not null;


-- Helpers -----------------------------------------------------------------------

-- True when the caller is named on a rule of this kind at any branch where the
-- doctor may be rostered. Lets a named approver see the requests they decide.
create or replace function app.is_rule_approver_for(p_kind text, p_doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.branch_approval_rules r
    join public.doctor_branches db on db.branch_id = r.branch_id and db.doctor_id = p_doctor_id
    where r.entity_id = app.current_entity_id()
      and r.kind = p_kind
      and app.current_user_id() in (r.first_approver_user_id, r.second_approver_user_id)
  );
$$;

-- What the caller may do with a pending request now: 'first' (approve the
-- first stage of two), 'final' (approve or reject for good), or null.
create or replace function app.approval_step(
  p_kind text,
  p_branch_id uuid,
  p_doctor_id uuid,
  p_first_done boolean,
  p_default_allowed boolean
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := app.current_user_id();
  v_rule public.branch_approval_rules;
begin
  if v_me is null or p_doctor_id is not distinct from app.current_doctor_id() then
    return null;
  end if;
  if app.is_entity_admin() then
    return 'final';
  end if;

  select * into v_rule from public.branch_approval_rules
  where entity_id = app.current_entity_id() and branch_id = p_branch_id and kind = p_kind;

  if v_rule.id is null then
    return case when p_default_allowed then 'final' end;
  end if;

  if not p_first_done then
    if v_me = v_rule.first_approver_user_id then
      return case when v_rule.second_approver_user_id is null then 'final' else 'first' end;
    end if;
    return null;
  end if;

  return case when v_me = v_rule.second_approver_user_id then 'final' end;
end;
$$;

create or replace function app.leave_step(r public.leave_requests)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when r.status = 'pending' then app.approval_step(
    'leave',
    (select d.home_branch_id from public.doctors d where d.id = r.doctor_id),
    r.doctor_id,
    r.first_approved_at is not null,
    app.can_manage_leave_for(r.doctor_id)
  ) end;
$$;

create or replace function app.regularisation_step(r public.regularisation_requests)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when r.status = 'pending' then app.approval_step(
    'regularisation',
    (select s.branch_id from public.shifts s where s.id = r.shift_id),
    r.doctor_id,
    r.first_approved_at is not null,
    app.can_decide_regularisation_for(r.doctor_id)
  ) end;
$$;

-- Named regularisation approvers also record the approved attendance, so the
-- attendance write policies (which use this helper) admit them.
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
      )
      or (select app.is_rule_approver_for('regularisation', p_doctor_id));
$$;


-- Public entry points ---------------------------------------------------------------

create or replace function public.leave_step(p_request_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select app.leave_step(r) from public.leave_requests r
  where r.id = p_request_id and r.entity_id = app.current_entity_id();
$$;

create or replace function public.regularisation_step(p_request_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select app.regularisation_step(r) from public.regularisation_requests r
  where r.id = p_request_id and r.entity_id = app.current_entity_id();
$$;

create or replace function public.can_decide_regularisation(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.regularisation_step(p_request_id) is not null;
$$;

create or replace function public.decide_leave(p_request_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.leave_requests;
  v_step text;
begin
  select * into r from public.leave_requests
  where id = p_request_id and entity_id = app.current_entity_id() for update;
  if r.id is null then
    raise exception 'That request no longer exists.' using errcode = '22023';
  end if;
  if r.status <> 'pending' then
    raise exception 'This request has already been decided.' using errcode = '22023';
  end if;
  v_step := app.leave_step(r);
  if v_step is null then
    raise exception 'You are not the approver for this request at this stage.' using errcode = '42501';
  end if;

  if p_approve and v_step = 'first' then
    update public.leave_requests
    set first_approver_user_id = app.current_user_id(), first_approved_at = now(),
        decision_note = nullif(btrim(p_note), '')
    where id = r.id;
    return;
  end if;

  perform app.apply_leave_decision(r.id, p_approve, nullif(btrim(p_note), ''), false);
end;
$$;

-- Marks a request decided, or records the first of two approvals. For a final
-- approval the app records attendance first (it owns the round-off engine).
create or replace function public.decide_regularisation(p_request_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.regularisation_requests;
  v_step text;
begin
  select * into r from public.regularisation_requests
  where id = p_request_id and entity_id = app.current_entity_id() for update;
  if r.id is null then
    raise exception 'That request no longer exists.' using errcode = '22023';
  end if;
  if r.status <> 'pending' then
    raise exception 'This request has already been decided.' using errcode = '22023';
  end if;
  v_step := app.regularisation_step(r);
  if v_step is null then
    raise exception 'You are not the approver for this request at this stage.' using errcode = '42501';
  end if;

  if p_approve and v_step = 'first' then
    update public.regularisation_requests
    set first_approver_user_id = app.current_user_id(), first_approved_at = now(),
        decision_note = nullif(btrim(p_note), '')
    where id = r.id;
    return;
  end if;

  update public.regularisation_requests
  set status = case when p_approve then 'approved'::public.request_status else 'rejected'::public.request_status end,
      approver_user_id = app.current_user_id(),
      decided_at = now(),
      decision_note = coalesce(nullif(btrim(p_note), ''), decision_note),
      attendance_record_id = case when p_approve
        then (select a.id from public.attendance_records a where a.shift_id = r.shift_id) end
  where id = r.id;
end;
$$;


-- Visibility for named approvers ---------------------------------------------------

alter policy leave_requests_select on public.leave_requests
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('leave.view'))
            and (select app.doctor_in_user_branches(doctor_id)))
        or (select app.is_rule_approver_for('leave', doctor_id))
      )
    )
  );

alter policy leave_request_dates_select on public.leave_request_dates
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('leave.view'))
            and (select app.doctor_in_user_branches(doctor_id)))
        or (select app.is_rule_approver_for('leave', doctor_id))
      )
    )
  );

alter policy regularisation_requests_select on public.regularisation_requests
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('timesheets.view'))
            and (select app.doctor_in_user_branches(doctor_id)))
        or (select app.is_rule_approver_for('regularisation', doctor_id))
      )
    )
  );

alter policy doctors_select on public.doctors
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or ((select app.has_permission('doctors.view'))
            and (select app.doctor_in_user_branches(id)))
        or (select app.is_rule_approver_for('leave', id))
        or (select app.is_rule_approver_for('regularisation', id))
      )
    )
  );


-- Grants ----------------------------------------------------------------------------

revoke all on function app.is_rule_approver_for(text, uuid) from public, anon;
revoke all on function app.approval_step(text, uuid, uuid, boolean, boolean) from public, anon, authenticated;
revoke all on function app.leave_step(public.leave_requests) from public, anon, authenticated;
revoke all on function app.regularisation_step(public.regularisation_requests) from public, anon, authenticated;
revoke all on function public.leave_step(uuid) from public, anon;
revoke all on function public.regularisation_step(uuid) from public, anon;
grant execute on function app.is_rule_approver_for(text, uuid) to authenticated;
grant execute on function public.leave_step(uuid) to authenticated;
grant execute on function public.regularisation_step(uuid) to authenticated;
