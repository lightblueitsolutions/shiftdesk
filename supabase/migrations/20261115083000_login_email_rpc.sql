-- ShiftDesk — Callable wrapper for username sign-in
--
-- app.email_for_username() lives in the `app` schema, which is deliberately not
-- exposed through the Supabase API — that is what stops anyone reaching the
-- authorisation helpers over HTTP. But the sign-in server action has to reach
-- it somehow, and PostgREST only exposes `public`.
--
-- So this is a thin wrapper in `public` whose protection is the grant rather
-- than the schema: EXECUTE goes to service_role alone. PostgREST will publish
-- the endpoint, and a request carrying the anon or a user's key gets 403
-- because neither role may execute it. Only the server action, holding the
-- service key, can call it.
--
-- The alternative — exposing the whole `app` schema — would have put every
-- authorisation helper on the public API to save one wrapper function.

create or replace function public.resolve_login_email(lookup_username text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  -- citext is installed in the `extensions` schema, and search_path is pinned
  -- to '' above, so the cast has to name it explicitly.
  select app.email_for_username(resolve_login_email.lookup_username::extensions.citext);
$$;

comment on function public.resolve_login_email(text) is
  'Sign-in only: resolves a username to its Supabase Auth email. Granted to service_role alone, so the anon key gets 403 and cannot enumerate usernames.';

revoke all on function public.resolve_login_email(text) from public;
revoke all on function public.resolve_login_email(text) from anon, authenticated;
grant execute on function public.resolve_login_email(text) to service_role;
