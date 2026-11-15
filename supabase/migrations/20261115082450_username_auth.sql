-- ShiftDesk — Username-based sign-in
--
-- Ibrahim's requirement is that the login form takes a username and password.
-- Supabase Auth is email-native, so sign-in resolves the username to the
-- account's email first and then authenticates with that.
--
-- Where that resolution runs is a security decision, not a convenience one.
-- Exposing it to the browser — a function callable by `anon` that returns an
-- email for a username — would hand anyone with the public key a username and
-- email enumeration oracle over every clinic on the platform. So the function
-- below is granted to `service_role` only, and is called from a Next.js server
-- action that holds the service key. The browser sends a username and gets back
-- a session or a failure, and never sees an email address.
--
-- The lookup reads the email from auth.users rather than from public.users, so
-- it cannot go stale if the two ever disagree: the address it returns is by
-- construction the one Supabase Auth will accept.

-- A username has to be typeable and unambiguous, since it is the only
-- identifier a doctor is given. Checked at the boundary because the value
-- comes from an admin filling in a form.
alter table users
  add constraint users_username_format
  check (username ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,63}$');

comment on constraint users_username_format on users is
  'Letters, digits, dot, underscore and hyphen; 3 to 64 characters, not starting with punctuation.';


create or replace function app.email_for_username(lookup_username citext)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select au.email
  from public.users u
  join auth.users au on au.id = u.auth_user_id
  where u.username = email_for_username.lookup_username
    and u.is_active;
$$;

comment on function app.email_for_username(citext) is
  'Resolves a login username to the Supabase Auth email. service_role only: callable by anon it would be a username/email enumeration oracle.';

-- Belt and braces. The default grants on a new function include PUBLIC, so
-- revoking before granting is what actually keeps this off the anon key.
revoke all on function app.email_for_username(citext) from public;
revoke all on function app.email_for_username(citext) from anon, authenticated;
grant execute on function app.email_for_username(citext) to service_role;
