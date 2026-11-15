-- ShiftDesk — Public-facing Organization ID
--
-- Light Blue standard (Product Blueprint §2): every client organisation gets a
-- 10-digit random numeric ID, assigned once, never editable, never sequential.
-- Clients quote it to support, and it is the join key for any future
-- cross-product billing or admin dashboard.
--
-- Sequential would leak the client count to anyone who signs up, which is
-- the stated reason for making it random rather than a serial.
--
-- The blueprint's sketch puts the generator inline as a column default and
-- says to retry collisions in the application. Retrying here instead means a
-- collision cannot surface as a failed signup, and no future caller has to
-- remember to handle it. At 9e9 possible values a collision is already
-- remote; the loop makes it a non-event rather than an incident.
--
-- Note that plain `=` is safe in this function, unlike the citext comparison
-- in 20261115085000: bigint equality lives in pg_catalog, which Postgres
-- always searches even when search_path is empty.

create or replace function app.new_org_id()
returns bigint
language plpgsql
volatile
set search_path = ''
as $$
declare
  candidate bigint;
  attempts  integer := 0;
begin
  loop
    candidate := floor(random() * 9000000000 + 1000000000)::bigint;
    exit when not exists (
      select 1 from public.entities where org_id = candidate
    );

    attempts := attempts + 1;
    if attempts >= 100 then
      raise exception
        'Could not allocate a free org_id after % attempts', attempts;
    end if;
  end loop;

  return candidate;
end;
$$;

comment on function app.new_org_id() is
  'Allocates an unused 10-digit random Organization ID, retrying on collision.';

-- Added nullable first, then backfilled, then constrained. Adding it straight
-- away as NOT NULL DEFAULT app.new_org_id() would make Postgres rewrite the
-- table while the default reads that same table, which is not worth the risk
-- for the sake of one statement.
alter table entities add column org_id bigint;

alter table entities
  add constraint entities_org_id_unique unique (org_id);

-- Row by row rather than one UPDATE: inside a single statement every call
-- would see the same snapshot and two rows could draw the same number, which
-- the loop above could not detect. A row-at-a-time backfill sees the rows
-- already written by this transaction.
do $$
declare
  target uuid;
begin
  for target in
    select id from entities where org_id is null order by created_at
  loop
    update entities set org_id = app.new_org_id() where id = target;
  end loop;
end;
$$;

alter table entities
  alter column org_id set default app.new_org_id(),
  alter column org_id set not null;

alter table entities
  add constraint entities_org_id_ten_digits
  check (org_id between 1000000000 and 9999999999);

comment on column entities.org_id is
  'Public-facing Organization ID (Light Blue Product Blueprint §2). Ten random digits, assigned once, permanent. Shown read-only in Settings and quoted to support. `id` remains the internal key that foreign keys point at.';

-- "Assigned once — never changes, never editable." Enforced here rather than
-- left to the UI, because the UI is not the only thing that can issue an
-- UPDATE, and a client's support history is pinned to this number.
create or replace function app.reject_org_id_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.org_id is distinct from old.org_id then
    raise exception 'entities.org_id is permanent and cannot be changed';
  end if;
  return new;
end;
$$;

create trigger entities_org_id_immutable
  before update of org_id on entities
  for each row execute function app.reject_org_id_change();

comment on trigger entities_org_id_immutable on entities is
  'Organization IDs are permanent: clients quote them to support and they are the key for cross-product billing.';
