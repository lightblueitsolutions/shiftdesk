-- Ibrahim's 17 Nov 2026 asks, part 1: leave allowance period, +91 phone
-- numbers, and named shift templates (presets) that can be assigned to doctors.

-- ---------------------------------------------------------------------------
-- Casual leave allowance per period
-- ---------------------------------------------------------------------------
-- The quota was always enforced per calendar month (apply_leave), though the
-- form said "per year". Monthly stays the default so nothing changes for
-- existing doctors; quarters, half-years and years are calendar-aligned.
alter table doctors
  add column casual_leave_period text not null default 'monthly',
  add constraint doctors_casual_leave_period_valid
    check (casual_leave_period in ('monthly', 'quarterly', 'half_yearly', 'yearly'));

create or replace function app.leave_period_start(p_date date, p_period text)
returns date
language sql
immutable
set search_path = ''
as $$
  select case p_period
    when 'quarterly' then date_trunc('quarter', p_date)::date
    when 'half_yearly' then make_date(extract(year from p_date)::int, case when extract(month from p_date) <= 6 then 1 else 7 end, 1)
    when 'yearly' then date_trunc('year', p_date)::date
    else date_trunc('month', p_date)::date
  end
$$;

create or replace function app.leave_period_end(p_start date, p_period text)
returns date
language sql
immutable
set search_path = ''
as $$
  select (p_start + case p_period
    when 'quarterly' then interval '3 months'
    when 'half_yearly' then interval '6 months'
    when 'yearly' then interval '1 year'
    else interval '1 month'
  end)::date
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

  -- Quota: total casual days per allowance period (the doctor's
  -- casual_leave_period: calendar month, quarter, half-year or year), pending
  -- and approved alike.
  if v_type.has_quota then
    for m in
      select app.leave_period_start(x, v_doc.casual_leave_period) as month, count(*) as days
      from unnest(v_dates) x group by 1
    loop
      if m.days + (
        select count(*) from public.leave_request_dates ld
        join public.leave_requests lr on lr.id = ld.request_id
        where ld.doctor_id = v_doc.id and lr.leave_type_code = v_type.code
          and lr.status in ('pending', 'approved')
          and ld.leave_date >= m.month and ld.leave_date < app.leave_period_end(m.month, v_doc.casual_leave_period)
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

-- ---------------------------------------------------------------------------
-- Phone numbers: always stored as +91 followed by ten digits
-- ---------------------------------------------------------------------------
update doctors set mobile = '+91' || right(regexp_replace(mobile, '\D', '', 'g'), 10)
  where mobile !~ '^\+91\d{10}$';
update users set phone = '+91' || right(regexp_replace(phone, '\D', '', 'g'), 10)
  where phone is not null and phone !~ '^\+91\d{10}$';
update branches set phone = '+91' || right(regexp_replace(phone, '\D', '', 'g'), 10)
  where phone is not null and phone !~ '^\+91\d{10}$';
update entities set super_admin_phone = '+91' || right(regexp_replace(super_admin_phone, '\D', '', 'g'), 10)
  where super_admin_phone is not null and super_admin_phone !~ '^\+91\d{10}$';
update entities set support_phone = '+91' || right(regexp_replace(support_phone, '\D', '', 'g'), 10)
  where support_phone is not null and support_phone !~ '^\+91\d{10}$';

alter table doctors  add constraint doctors_mobile_e164_in check (mobile ~ '^\+91[6-9]\d{9}$');
alter table users    add constraint users_phone_e164_in check (phone ~ '^\+91\d{10}$');
alter table branches add constraint branches_phone_e164_in check (phone ~ '^\+91\d{10}$');
alter table entities
  add constraint entities_super_admin_phone_e164_in check (super_admin_phone ~ '^\+91\d{10}$'),
  add constraint entities_support_phone_e164_in check (support_phone ~ '^\+91\d{10}$');

-- ---------------------------------------------------------------------------
-- Named shift templates ("presets")
-- ---------------------------------------------------------------------------
-- A reusable weekly pattern at one branch, e.g. "Morning 7:30–2:30, Sun off".
-- Assigning it to a doctor copies its days into that doctor's own weekly
-- template (shift_templates), which is what roster generation reads, so a
-- later edit to the preset never silently rewrites anyone's roster.
create table shift_presets (
  id          uuid primary key default gen_random_uuid(),
  entity_id   uuid not null references entities (id) on delete cascade,
  branch_id   uuid not null,
  name        text not null,
  -- Seven entries indexed by day of week (0 = Sunday):
  -- {"off": bool, "start": "HH:MM", "end": "HH:MM"}.
  days        jsonb not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),

  constraint shift_presets_id_entity_unique unique (entity_id, id),
  constraint shift_presets_name_unique unique (entity_id, name),
  constraint shift_presets_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint shift_presets_days_shape check (jsonb_typeof(days) = 'array' and jsonb_array_length(days) = 7),
  constraint shift_presets_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete cascade
);

create trigger set_updated_at before update on shift_presets
  for each row execute function extensions.moddatetime (updated_at);

create index shift_presets_entity_branch_idx on shift_presets (entity_id, branch_id);
create index shift_presets_branch_active_idx on shift_presets (branch_id, is_active);
create index shift_presets_entity_created_idx on shift_presets (entity_id, created_at desc);

alter table shift_presets enable row level security;

create policy shift_presets_select on shift_presets
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.is_entity_admin()) or (select app.has_permission('schedule.view'))))
  );

create policy shift_presets_write on shift_presets
  for all to authenticated
  using (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.is_entity_admin()) or (select app.has_permission('schedule.manage'))))
  )
  with check (
    (select app.is_platform_admin())
    or (entity_id = (select app.current_entity_id())
        and ((select app.is_entity_admin()) or (select app.has_permission('schedule.manage'))))
  );

-- Which preset a doctor's weekly template came from, for display only.
alter table shift_templates
  add column preset_id uuid,
  add constraint shift_templates_preset_fkey
    foreign key (entity_id, preset_id) references shift_presets (entity_id, id) on delete set null (preset_id);

create index shift_templates_preset_idx on shift_templates (preset_id) where preset_id is not null;
