"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type SignInResult = { ok: true } | { ok: false; error: string };

/**
 * ShiftDesk signs in with a username, not an email address.
 *
 * Supabase Auth is email-native, so the username is resolved to the account's
 * email first. That resolution happens here, on the server, with the service
 * role key — never in the browser. `public.resolve_login_email` is granted to
 * `service_role` alone precisely so the publishable key cannot be used to walk
 * usernames and harvest the email address behind each one.
 *
 * Both failure paths return the same message on purpose. Saying "no such user"
 * for an unknown username and "wrong password" for a known one would tell an
 * attacker which usernames exist across every clinic on the platform.
 */
export async function signInWithUsername(
  username: string,
  password: string,
): Promise<SignInResult> {
  const genericFailure: SignInResult = {
    ok: false,
    error: "Incorrect username or password.",
  };

  const trimmedUsername = username.trim();
  if (!trimmedUsername || !password) {
    return genericFailure;
  }

  const admin = createAdminClient();
  const { data: email, error: lookupError } = await admin.rpc(
    "resolve_login_email",
    { lookup_username: trimmedUsername },
  );

  if (lookupError) {
    console.error("Username resolution failed", lookupError);
    return { ok: false, error: "Sign-in is unavailable. Please try again." };
  }

  // No match, or the user has no auth identity yet because their invitation
  // has not been accepted.
  if (!email) {
    return genericFailure;
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (signInError) {
    return genericFailure;
  }

  return { ok: true };
}
