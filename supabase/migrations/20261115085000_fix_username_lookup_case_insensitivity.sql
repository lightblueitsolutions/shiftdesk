-- ShiftDesk — Make username sign-in case-insensitive again
--
-- `users.username` is citext, so the unique index on it is case-insensitive:
-- the database will not accept both "Demo" and "demo" as usernames. But the
-- lookup that sign-in depends on was case-SENSITIVE, so "demo" could neither
-- be registered nor used to sign in. A doctor typing their own username in
-- the wrong case was told their password was wrong.
--
-- The cause is the interaction of two things that are each correct on their
-- own. citext is installed in the `extensions` schema, and these functions pin
-- `search_path = ''` so that a caller cannot shadow a table or operator a
-- SECURITY DEFINER function relies on. But operator resolution also goes
-- through search_path: with it empty, citext's own `=` is invisible, so
-- Postgres falls back to text equality via citext's implicit cast to text.
-- No error, no warning — just a silently case-sensitive comparison.
--
-- Casting the argument to citext, as the caller does, is therefore not enough.
-- The operator itself has to be schema-qualified.
--
--   'Demo'::citext = 'demo'::citext                      -- false under search_path = ''
--   'Demo'::citext operator(extensions.=) 'demo'::citext -- true
--
-- Any future comparison of citext values inside a function with a pinned
-- search_path needs the same treatment. That covers emails as well as
-- usernames, so this is a trap worth remembering rather than a one-off.

create or replace function app.email_for_username(lookup_username extensions.citext)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select au.email
  from public.users u
  join auth.users au on au.id = u.auth_user_id
  -- operator(extensions.=), not =. See the header: plain `=` resolves to text
  -- equality here and silently makes the lookup case-sensitive.
  where u.username operator(extensions.=) email_for_username.lookup_username
    and u.is_active;
$$;

comment on function app.email_for_username(extensions.citext) is
  'Resolves a login username to the Supabase Auth email, case-insensitively. service_role only: callable by anon it would be a username/email enumeration oracle. The citext equality operator must stay schema-qualified — see the migration header.';

revoke all on function app.email_for_username(extensions.citext) from public;
revoke all on function app.email_for_username(extensions.citext) from anon, authenticated;
grant execute on function app.email_for_username(extensions.citext) to service_role;
