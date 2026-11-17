"use server";

import { redirect } from "next/navigation";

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

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { error: GENERIC_SIGN_IN_FAILURE, email };
  }

  redirect("/platform");
}
