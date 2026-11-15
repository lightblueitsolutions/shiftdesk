-- ShiftDesk — Remove anonymous access entirely
--
-- Nothing in ShiftDesk is public. There is no marketing page served from the
-- database, no self-signup (spec §15 provisions every tenant by hand), and no
-- unauthenticated read of any kind.
--
-- Supabase grants `anon` and `authenticated` broad table privileges in `public`
-- by default, with RLS as the thing that actually restricts rows. Relying on
-- that alone means a single table created later without RLS, or with a policy
-- that names no role, is immediately world-readable through the public key.
-- Revoking `anon` outright removes that whole class of mistake: a future
-- mistake then fails closed instead of leaking.
--
-- This does not affect signing in. Supabase Auth runs in its own service and
-- does not need table privileges, and username resolution runs server-side
-- under service_role (20261115001500_username_auth.sql).

revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

-- Future objects too, so a later migration cannot reintroduce anon access by
-- simply creating a table.
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke all on functions from anon;

-- The migration role is not always the role that will create objects later, so
-- pin the same defaults for the roles Supabase uses to run DDL.
alter default privileges for role postgres in schema public revoke all on tables    from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon;

-- `app` holds the authorisation helpers. It was never granted to anon; this is
-- here so the intent is stated in one place rather than inferred.
revoke all on schema app from anon;
