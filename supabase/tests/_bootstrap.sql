-- Minimal stand-in for the parts of a Supabase project the migrations rely on,
-- so the SQL tests can run against a plain local Postgres 16 (no Docker).
-- Only what the migrations and tests touch is stubbed; this is not a
-- faithful copy of Supabase's auth schema.

create schema if not exists extensions;
create schema if not exists auth;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;

grant usage on schema public, extensions, auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  phone text,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_app_meta_data jsonb default '{}'::jsonb,
  raw_user_meta_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create table if not exists auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  not_after timestamptz,
  created_at timestamptz default now()
);
grant select on auth.users, auth.sessions to authenticated, service_role;

-- Supabase's OAuth 2.1 server tables, as far as the AI assistant migration uses them.
alter table auth.sessions add column if not exists oauth_client_id uuid;
create table if not exists auth.oauth_clients (
  id uuid primary key default gen_random_uuid(),
  client_name text,
  deleted_at timestamptz
);
create table if not exists auth.oauth_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  client_id uuid references auth.oauth_clients (id) on delete cascade,
  revoked_at timestamptz
);

create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$$;

create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

create or replace function auth.role() returns text language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
  )::text
$$;

grant execute on all functions in schema auth to anon, authenticated, service_role;

-- Supabase puts the extensions schema on every role's search_path.
do $$ begin
  execute format('alter database %I set search_path = "$user", public, extensions', current_database());
end $$;

-- Supabase's managed auto-RLS event-trigger function (see
-- shiftdesk-tooling-constraints): a migration revokes it from the public key.
create or replace function public.rls_auto_enable() returns event_trigger language plpgsql as $$ begin end $$;
