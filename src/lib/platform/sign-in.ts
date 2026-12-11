"use server";

import { redirect } from "next/navigation";

import { bookPasswordAttempt, clearPasswordAttempt, clientIp, LOCKOUT_MESSAGE, lockoutKeys } from "@/lib/auth/lockout";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const GENERIC_SIGN_IN_FAILURE = "Incorrect email or password.";

export type PlatformSignInState = {
  error: string;
  email: string;
};

/**
 * Platform admins sign in with their own email, unlike tenant users (who
 * sign in by username — see `lib/auth/sign-in.ts`). There is no username
 * layer for `platform_admins`: Supabase Auth's own email/password check is
 * the whole mechanism, so this skips the `resolve_login_email` RPC entirely.
 *
 * It shares the tenant sign-in's lockout (BUG-09): 5 failures per email and
 * 30 per IP in 15 minutes, booked before the password is checked.
 */
export async function platformSignInFormAction(
  _previous: PlatformSignInState | null,
  formData: FormData,
): Promise<PlatformSignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { error: GENERIC_SIGN_IN_FAILURE, email };
  }

  const admin = createAdminClient();
  const booked = await bookPasswordAttempt(admin, [lockoutKeys.platform(email)], await clientIp());
  if (!booked) {
    return { error: LOCKOUT_MESSAGE, email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: GENERIC_SIGN_IN_FAILURE, email };
  }
  await clearPasswordAttempt(admin, booked);

  redirect("/platform");
}
