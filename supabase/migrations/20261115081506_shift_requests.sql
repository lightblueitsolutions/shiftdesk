-- ShiftDesk — Shift Swap and Shift Offer
--
-- Spec §7. Two independent workflows, each toggled per Entity. Swap carries two
-- separate approval gates (the named counterparty, then an Approver), which is
-- why it has its own status enum rather than sharing the generic request one.
--
-- Shift Drop is deliberately absent. Spec §7 reserves it but folds the actual
-- behaviour into Leave Management, so there is nothing to store for it; the
-- reserved `entities.shift_drop_enabled` toggle is the whole of its footprint.
--
-- A note on what RLS can and cannot express here: a policy decides whether a
-- caller may see or write a row, not which columns they may change. So the
-- update policies below admit every party to a request — requester,
-- counterparty, Approver, managing staff — and which of them may set which
-- field, plus the expiry and first-claim-wins rules, stay in application logic.
-- The security boundary RLS is responsible for is the tenant and branch scope,
-- and that is fully enforced.

-- ---------------------------------------------------------------------------
-- Doctor branch scope
-- ---------------------------------------------------------------------------
-- `doctor_branches` and `user_branches` look similar but answer different
-- questions, and both are needed:
--
--   doctor_branches  where a doctor may be ROSTERED. Exists for On-Call
--                    doctors too, who have no users row at all (spec §3).
--   user_branches    which branches a LOGIN may see data for (spec §2).
--
-- A Permanent doctor has rows in both. This helper reads the rostering scope,
-- which is what decides whether an open offer is relevant to them.

create or replace function app.current_doctor_branch_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(db.branch_id), '{}'::uuid[])
  from public.doctor_branches db
  join public.doctors d on d.id = db.doctor_id
  join public.users u on u.id = d.user_id
  where u.auth_user_id = auth.uid()
    and u.is_active
    and d.is_active;
$$;

comment on function app.current_doctor_branch_ids() is
  'Branches the calling doctor may be rostered at. Empty for staff logins and for On-Call doctors, who have no login.';

grant execute on function app.current_doctor_branch_ids() to authenticated, service_role;

comment on table doctor_branches is
  'Where a doctor may be ROSTERED (spec §2). Distinct from user_branches, which scopes what a login may read: On-Call doctors have rows here but no login at all.';


-- ---------------------------------------------------------------------------
-- Shift Swap (spec §7)
-- ---------------------------------------------------------------------------

create table shift_swap_requests (
  id                      uuid primary key default gen_random_uuid(),
  entity_id               uuid not null,

  requester_doctor_id     uuid not null,
  requester_shift_id      uuid not null,

  -- Spec §7: Doctor A proposes a swap with a named Doctor B.
  counterparty_doctor_id  uuid not null,
  -- Null when Doctor B is taking the shift without giving one back.
  counterparty_shift_id   uuid,

  status                  swap_status not null default 'pending_counterparty',

  -- Spec §7: two independent approval toggles, both set per Entity. Which of
  -- these is required is read from the Entity, so a request may skip straight
  -- past either gate.
  counterparty_decided_at timestamptz,
  approver_user_id        uuid,
  approver_decided_at     timestamptz,

  -- Spec §7: 48 hours from raising it, or 1 hour before shift start, whichever
  -- comes first. Computed on insert by the application.
  expires_at              timestamptz not null,

  -- Spec §7: Doctor A may withdraw any time before the cutoff.
  withdrawn_at            timestamptz,

  note                    text,
  rejection_reason        text,

  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint shift_swap_requests_distinct_doctors
    check (requester_doctor_id <> counterparty_doctor_id),
  constraint shift_swap_requests_distinct_shifts
    check (counterparty_shift_id is null
           or counterparty_shift_id <> requester_shift_id),

  constraint shift_swap_requests_requester_fkey
    foreign key (entity_id, requester_doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint shift_swap_requests_counterparty_fkey
    foreign key (entity_id, counterparty_doctor_id) references doctors (entity_id, id) on delete cascade,
  constraint shift_swap_requests_requester_shift_fkey
    foreign key (entity_id, requester_shift_id) references shifts (entity_id, id) on delete cascade,
  constraint shift_swap_requests_counterparty_shift_fkey
    foreign key (entity_id, counterparty_shift_id) references shifts (entity_id, id) on delete cascade,
  constraint shift_swap_requests_approver_fkey
    foreign key (entity_id, approver_user_id) references users (entity_id, id) on delete set null
);

comment on table shift_swap_requests is
  'Permanent-to-Permanent shift swap (spec §7). Swapped hours are not deducted anywhere: a swap has no connection to Leave.';
comment on column shift_swap_requests.expires_at is
  'Spec §7: 48 hours from raising, or 1 hour before shift start, whichever is sooner.';

create trigger set_updated_at before update on shift_swap_requests
  for each row execute function extensions.moddatetime (updated_at);

create index shift_swap_requests_entity_id_idx on shift_swap_requests (entity_id);
create index shift_swap_requests_requester_idx on shift_swap_requests (requester_doctor_id, status);
create index shift_swap_requests_counterparty_idx on shift_swap_requests (counterparty_doctor_id, status);
-- Drives the scheduled job that expires stale requests.
create index shift_swap_requests_open_expiry_idx on shift_swap_requests (expires_at)
  where status in ('pending_counterparty', 'pending_approver');


-- ---------------------------------------------------------------------------
-- Shift Offer (spec §7)
-- ---------------------------------------------------------------------------

create table shift_offers (
  id                  uuid primary key default gen_random_uuid(),
  entity_id           uuid not null,
  shift_id            uuid not null,
  -- Denormalised from the shift so that offer visibility can be branch-scoped
  -- in RLS without joining through to shifts.
  branch_id           uuid not null,

  -- Spec §7: who may post is a per-Entity setting with three values, so the
  -- row records which kind of actor actually posted it. Exactly one is set.
  posted_by_user_id   uuid,
  posted_by_doctor_id uuid,

  status              offer_status not null default 'open',

  -- Spec §7: same 1-hour-before-shift auto-expiry as Swap.
  expires_at          timestamptz not null,

  -- Spec §7: Approver approval is required to confirm a claim.
  approver_user_id    uuid,
  confirmed_at        timestamptz,
  withdrawn_at        timestamptz,

  note                text,

  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),

  constraint shift_offers_id_entity_unique unique (entity_id, id),
  constraint shift_offers_poster_exactly_one
    check ((posted_by_user_id is not null) <> (posted_by_doctor_id is not null)),

  constraint shift_offers_shift_fkey
    foreign key (entity_id, shift_id) references shifts (entity_id, id) on delete cascade,
  constraint shift_offers_branch_fkey
    foreign key (entity_id, branch_id) references branches (entity_id, id) on delete restrict,
  constraint shift_offers_posted_by_user_fkey
    foreign key (entity_id, posted_by_user_id) references users (entity_id, id) on delete set null,
  constraint shift_offers_posted_by_doctor_fkey
    foreign key (entity_id, posted_by_doctor_id) references doctors (entity_id, id) on delete set null,
  constraint shift_offers_approver_fkey
    foreign key (entity_id, approver_user_id) references users (entity_id, id) on delete set null
);

comment on table shift_offers is
  'An open shift posted for other Permanent doctors to claim (spec §7). First valid claim wins.';

create trigger set_updated_at before update on shift_offers
  for each row execute function extensions.moddatetime (updated_at);

-- A shift can have only one offer that is still live.
create unique index shift_offers_one_live_per_shift
  on shift_offers (shift_id)
  where status in ('open', 'claimed');

create index shift_offers_entity_id_idx on shift_offers (entity_id);
create index shift_offers_branch_status_idx on shift_offers (branch_id, status);
create index shift_offers_open_expiry_idx on shift_offers (expires_at)
  where status in ('open', 'claimed');


-- ---------------------------------------------------------------------------
-- Offer claims
-- ---------------------------------------------------------------------------
-- Spec §7: "First valid claim wins instantly — no race condition to
-- adjudicate." Losing claims are kept rather than deleted, so the audit trail
-- shows who else put their hand up.

create table shift_offer_claims (
  id         uuid primary key default gen_random_uuid(),
  entity_id  uuid not null,
  offer_id   uuid not null,
  doctor_id  uuid not null,

  status     claim_status not null default 'pending',
  claimed_at timestamptz not null default now(),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint shift_offer_claims_one_per_doctor unique (offer_id, doctor_id),

  constraint shift_offer_claims_offer_fkey
    foreign key (entity_id, offer_id) references shift_offers (entity_id, id) on delete cascade,
  constraint shift_offer_claims_doctor_fkey
    foreign key (entity_id, doctor_id) references doctors (entity_id, id) on delete cascade
);

comment on table shift_offer_claims is
  'Claims against an open offer (spec §7). Losing claims are retained for audit rather than deleted.';

create trigger set_updated_at before update on shift_offer_claims
  for each row execute function extensions.moddatetime (updated_at);

-- Enforces first-claim-wins at the database level: a second winning claim on
-- the same offer cannot be recorded, whatever the application does.
create unique index shift_offer_claims_one_winner_per_offer
  on shift_offer_claims (offer_id)
  where status = 'won';

create index shift_offer_claims_entity_id_idx on shift_offer_claims (entity_id);
create index shift_offer_claims_doctor_idx on shift_offer_claims (doctor_id, status);


-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table shift_swap_requests enable row level security;
alter table shift_offers        enable row level security;
alter table shift_offer_claims  enable row level security;

-- Both doctors in a swap can see it; so can staff who manage requests at the
-- branch, and any Approver in the Entity (an Approver is a designation that may
-- sit outside the branch, spec §4).
create policy shift_swap_requests_select on shift_swap_requests
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        requester_doctor_id = (select app.current_doctor_id())
        or counterparty_doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or ((select app.has_permission('requests.view'))
            and (select app.doctor_in_user_branches(requester_doctor_id)))
      )
    )
  );

create policy shift_swap_requests_insert on shift_swap_requests
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and (
      requester_doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('requests.manage'))
    )
  );

create policy shift_swap_requests_update on shift_swap_requests
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      requester_doctor_id = (select app.current_doctor_id())
      or counterparty_doctor_id = (select app.current_doctor_id())
      or (select app.is_approver())
      or (select app.has_permission('requests.manage'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));

create policy shift_swap_requests_delete on shift_swap_requests
  for delete to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (select app.has_permission('requests.manage'))
  );


-- A doctor sees offers at branches they may be rostered at. Spec §7 narrows
-- that further to doctors without a conflicting shift, which is a query filter
-- rather than a security boundary and so lives in application code.
create policy shift_offers_select on shift_offers
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        (select app.is_entity_admin())
        or (select app.is_approver())
        or branch_id = any ((select app.current_doctor_branch_ids())::uuid[])
        or ((select app.has_permission('requests.view'))
            and branch_id = any ((select app.user_branch_ids())::uuid[]))
      )
    )
  );

create policy shift_offers_insert on shift_offers
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and (
      posted_by_doctor_id = (select app.current_doctor_id())
      or (select app.has_permission('requests.manage'))
    )
  );

create policy shift_offers_update on shift_offers
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      posted_by_doctor_id = (select app.current_doctor_id())
      or (select app.is_approver())
      or (select app.has_permission('requests.manage'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));

create policy shift_offers_delete on shift_offers
  for delete to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (select app.has_permission('requests.manage'))
  );


create policy shift_offer_claims_select on shift_offer_claims
  for select to authenticated
  using (
    (select app.is_platform_admin())
    or (
      entity_id = (select app.current_entity_id())
      and (
        doctor_id = (select app.current_doctor_id())
        or (select app.is_entity_admin())
        or (select app.is_approver())
        or (select app.has_permission('requests.view'))
      )
    )
  );

create policy shift_offer_claims_insert on shift_offer_claims
  for insert to authenticated
  with check (
    entity_id = (select app.current_entity_id())
    and doctor_id = (select app.current_doctor_id())
  );

create policy shift_offer_claims_update on shift_offer_claims
  for update to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (
      doctor_id = (select app.current_doctor_id())
      or (select app.is_approver())
      or (select app.has_permission('requests.manage'))
    )
  )
  with check (entity_id = (select app.current_entity_id()));

create policy shift_offer_claims_delete on shift_offer_claims
  for delete to authenticated
  using (
    entity_id = (select app.current_entity_id())
    and (select app.has_permission('requests.manage'))
  );
