-- Leave workflow (spec section 11): apply, decide, withdraw.
--
-- These run as SECURITY DEFINER because approving leave rewrites the roster,
-- and a leave approver need not hold schedule.manage. Each function therefore
-- checks its caller explicitly, against the same helpers RLS uses, before it
-- touches anything, and every row it reads is pinned to the caller's entity.
--
-- Roster effect of an approved date: the doctor's working shift that day is
-- turned into a 'leave' row in place (or a leave row is added if the day had
-- none), and recorded on the leave date so the change can be undone. Nothing
-- is deleted. A date that is already a weekly off or off day is left as it
-- is; a date with attendance recorded as worked cannot be taken as leave.
-- Withdrawing approved leave turns those rows back into the doctor's weekly
-- template day, as drafts for review.

-- Who may act on a doctor's leave: the doctor themself, or staff holding
-- leave.approve (or an Approver / entity admin) who can see that doctor.
create or replace function app.can_manage_leave_for(p_doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select app.is_entity_admin())
      or (
        ((select app.is_approver()) or (select app.has_permission('leave.approve')))
        and (select app.doctor_in_user_branches(p_doctor_id))
      );
$$;

create or replace function app.apply_leave_decision(p_request_id uuid, p_approve boolean, p_note text, p_auto boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.leave_requests;
  d record;
  v_leave_id uuid;
begin
  select * into r from public.leave_requests where id = p_request_id for update;
  if r.status <> 'pending' then
    raise exception 'This request has already been decided.' using errcode = '22023';
  end if;

  if not p_approve then
    update public.leave_requests
    set status = 'rejected', approver_user_id = app.current_user_id(), decided_at = now(), decision_note = p_note
    where id = r.id;
    return;
  end if;

  for d in select * from public.leave_request_dates where request_id = r.id order by leave_date loop
    v_leave_id := null;
    -- A day already off needs no change.
    if exists (
      select 1 from public.shifts s
      where s.doctor_id = r.doctor_id and s.shift_date = d.leave_date and s.day_type in ('weekly_off', 'off_day', 'leave')
    ) then
      continue;
    end if;

    if exists (
      select 1 from public.attendance_records a
      join public.shifts s on s.id = a.shift_id
      where s.doctor_id = r.doctor_id and s.shift_date = d.leave_date
        and a.status in ('present', 'regularised')
    ) then
      raise exception 'Attendance is already recorded as worked on %. Correct it in Timesheets first.',
        to_char(d.leave_date, 'DD Mon YYYY') using errcode = '22023';
    end if;

    if (select count(*) from public.shifts s
        where s.doctor_id = r.doctor_id and s.shift_date = d.leave_date and s.day_type = 'working') > 1 then
      raise exception 'There are two shifts on %. Remove one in Schedule before approving.',
        to_char(d.leave_date, 'DD Mon YYYY') using errcode = '22023';
    end if;

    update public.shifts s
    set day_type = 'leave', start_time = null, end_time = null, note = 'Leave'
    where s.doctor_id = r.doctor_id and s.shift_date = d.leave_date and s.day_type = 'working'
    returning s.id into v_leave_id;

    if v_leave_id is null then
      insert into public.shifts (entity_id, doctor_id, shift_date, day_type, source, publish_status, published_at, note, created_by_user_id)
      values (r.entity_id, r.doctor_id, d.leave_date, 'leave', 'one_off', 'published', now(), 'Leave', app.current_user_id())
      returning id into v_leave_id;
    end if;

    update public.leave_request_dates set shift_id = v_leave_id
    where request_id = r.id and leave_date = d.leave_date;
  end loop;

  update public.leave_requests
  set status = 'approved', approver_user_id = case when p_auto then null else app.current_user_id() end,
      decided_at = now(), decision_note = p_note, auto_approved = p_auto
  where id = r.id;
end;
$$;

create or replace function public.apply_leave(p_doctor_id uuid, p_leave_type text, p_dates date[], p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity uuid := app.current_entity_id();
  v_doc public.doctors;
  v_type public.leave_types;
  v_today date;
  v_dates date[];
  v_over boolean := false;
  v_id uuid;
  m record;
begin
  if v_entity is null then
    raise exception 'Not signed in.' using errcode = '42501';
  end if;

  select * into v_doc from public.doctors where id = p_doctor_id and entity_id = v_entity and is_active;
  if v_doc.id is null then
    raise exception 'That doctor is not available.' using errcode = '22023';
  end if;
  if v_doc.id is distinct from app.current_doctor_id() and not app.can_manage_leave_for(v_doc.id) then
    raise exception 'You cannot file leave for this doctor.' using errcode = '42501';
  end if;

  select * into v_type from public.leave_types where code = p_leave_type and is_active;
  if v_type.code is null then
    raise exception 'Choose a leave type.' using errcode = '22023';
  end if;

  select array_agg(distinct x order by x) into v_dates from unnest(p_dates) x where x is not null;
  if v_dates is null or array_length(v_dates, 1) = 0 then
    raise exception 'Choose at least one date.' using errcode = '22023';
  end if;
  if array_length(v_dates, 1) > 31 then
    raise exception 'A request can cover at most 31 days.' using errcode = '22023';
  end if;

  select (now() at time zone e.timezone)::date into v_today from public.entities e where e.id = v_entity;
  if not v_type.allows_retroactive and v_dates[1] < v_today + v_type.min_notice_days then
    raise exception '% must be filed at least % days ahead: the earliest date allowed is %.',
      v_type.name, v_type.min_notice_days, to_char(v_today + v_type.min_notice_days, 'DD Mon YYYY')
      using errcode = '22023';
  end if;

  if exists (
    select 1 from public.leave_request_dates ld
    join public.leave_requests lr on lr.id = ld.request_id
    where ld.doctor_id = v_doc.id and ld.leave_date = any (v_dates) and lr.status in ('pending', 'approved')
  ) then
    raise exception 'Some of these dates are already in another leave request.' using errcode = '23505';
  end if;

  -- Quota: total casual days per calendar month, pending and approved alike.
  if v_type.has_quota then
    for m in
      select date_trunc('month', x)::date as month, count(*) as days
      from unnest(v_dates) x group by 1
    loop
      if m.days + (
        select count(*) from public.leave_request_dates ld
        join public.leave_requests lr on lr.id = ld.request_id
        where ld.doctor_id = v_doc.id and lr.leave_type_code = v_type.code
          and lr.status in ('pending', 'approved')
          and ld.leave_date >= m.month and ld.leave_date < (m.month + interval '1 month')::date
      ) > v_doc.casual_leave_quota then
        v_over := true;
      end if;
    end loop;
  end if;

  insert into public.leave_requests (entity_id, doctor_id, leave_type_code, reason, days_count, is_over_quota)
  values (v_entity, v_doc.id, v_type.code, nullif(btrim(p_reason), ''), array_length(v_dates, 1), v_over)
  returning id into v_id;

  insert into public.leave_request_dates (entity_id, request_id, doctor_id, leave_date)
  select v_entity, v_id, v_doc.id, x from unnest(v_dates) x;

  -- Spec section 2: per-doctor auto-approve, never for an over-quota request.
  if v_doc.leave_auto_approve and not v_over then
    perform app.apply_leave_decision(v_id, true, null, true);
  end if;

  return v_id;
end;
$$;

create or replace function public.decide_leave(p_request_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.leave_requests;
begin
  select * into r from public.leave_requests where id = p_request_id and entity_id = app.current_entity_id();
  if r.id is null then
    raise exception 'That request no longer exists.' using errcode = '22023';
  end if;
  if not app.can_manage_leave_for(r.doctor_id) then
    raise exception 'You cannot decide leave for this doctor.' using errcode = '42501';
  end if;
  perform app.apply_leave_decision(r.id, p_approve, nullif(btrim(p_note), ''), false);
end;
$$;

create or replace function public.withdraw_leave(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.leave_requests;
begin
  select * into r from public.leave_requests
  where id = p_request_id and entity_id = app.current_entity_id() for update;
  if r.id is null then
    raise exception 'That request no longer exists.' using errcode = '22023';
  end if;
  if r.doctor_id is distinct from app.current_doctor_id() and not app.can_manage_leave_for(r.doctor_id) then
    raise exception 'You cannot withdraw this request.' using errcode = '42501';
  end if;
  if r.status not in ('pending', 'approved') then
    raise exception 'Only a pending or approved request can be withdrawn.' using errcode = '22023';
  end if;

  if r.status = 'approved' then
    -- Back to the weekly template's day; an off day where there is none.
    update public.shifts s
    set day_type = case
          when td.id is null then 'off_day'::public.day_type
          when td.is_weekly_off then 'weekly_off'::public.day_type
          else 'working'::public.day_type end,
        branch_id = coalesce(td.branch_id, s.branch_id),
        start_time = case when td.is_weekly_off then null else td.start_time end,
        end_time = case when td.is_weekly_off then null else td.end_time end,
        template_day_id = td.id,
        publish_status = 'draft', published_at = null,
        note = 'Leave withdrawn'
    from public.leave_request_dates ld
    left join public.shift_templates t on t.doctor_id = r.doctor_id and t.is_active
    left join public.shift_template_days td
      on td.template_id = t.id and td.day_of_week = extract(dow from ld.leave_date)::int
    where ld.request_id = r.id and s.id = ld.shift_id and s.day_type = 'leave';
  end if;

  update public.leave_requests set status = 'withdrawn', withdrawn_at = now() where id = r.id;
end;
$$;

revoke all on function app.can_manage_leave_for(uuid) from public, anon;
revoke all on function app.apply_leave_decision(uuid, boolean, text, boolean) from public, anon, authenticated;
revoke all on function public.apply_leave(uuid, text, date[], text) from public, anon;
revoke all on function public.decide_leave(uuid, boolean, text) from public, anon;
revoke all on function public.withdraw_leave(uuid) from public, anon;
grant execute on function app.can_manage_leave_for(uuid) to authenticated;
grant execute on function public.apply_leave(uuid, text, date[], text) to authenticated;
grant execute on function public.decide_leave(uuid, boolean, text) to authenticated;
grant execute on function public.withdraw_leave(uuid) to authenticated;
