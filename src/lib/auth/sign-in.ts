"use server";

import { redirect } from "next/navigation";

import { resolveSignInAccount } from "@/lib/auth/account-lookup";
import { bookPasswordAttempt, clearPasswordAttempt, clientIp, LOCKOUT_MESSAGE, lockoutKeys } from "@/lib/auth/lockout";
import { getCurrentUser, requiresSecondFactor } from "@/lib/auth/session";
import { secondFactorAlreadyCleared } from "@/lib/auth/two-factor";
import { setFirstFactorCookie } from "@/lib/auth/two-factor-policy";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { afterSignInPath } from "@/lib/auth/return-to";

export type SignInResult = { ok: true } | { ok: false; error: string };

const GENERIC_SIGN_IN_FAILURE = "Sign-in details incorrect.";

/**
 * ShiftDesk signs in with a username, email or mobile number (sign-in-flow-
 * standard.md §2). Supabase Auth is email-native, so the identity is resolved
 * to the account's email first, here on the server with the service role key
 * — never in the browser.
 *
 * Every failure path returns the same message on purpose. Saying "no such
 * account" for an unknown identity and "wrong password" for a known one would
 * tell an attacker which usernames, emails or mobile numbers exist across
 * every clinic on the platform.
 */
export async function signInWithUsername(
  identity: string,
  password: string,
): Promise<SignInResult> {
  const genericFailure: SignInResult = { ok: false, error: GENERIC_SIGN_IN_FAILURE };

  const trimmed = identity.trim();
  if (!trimmed || !password) return genericFailure;

  const admin = createAdminClient();

  // Resolve first so the lockout is keyed on the account, not on whichever
  // spelling of it was typed (BUG-09).
  const account = await resolveSignInAccount(trimmed);
  const keys = [lockoutKeys.typed(trimmed)];
  if (account) keys.push(lockoutKeys.account(account.userId));

  const booked = await bookPasswordAttempt(admin, keys, await clientIp());
  if (!booked) return { ok: false, error: LOCKOUT_MESSAGE };

  // An unknown identity leaves its booked attempt standing as a failure.
  if (!account) return genericFailure;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: account.email, password });
  if (error) return genericFailure;

  await clearPasswordAttempt(admin, booked);
  return { ok: true };
}

/**
 * Form-action wrapper for the sign-in page.
 *
 * On success this redirects rather than returning, so the browser lands on
 * the app with the session cookie already set. `redirect()` works by throwing,
 * which is why the call sits outside the result handling rather than inside a
 * try block that would swallow it.
 */
export type SignInFormState = {
  error: string;
  /** Whether the credentials were rejected, as opposed to sign-in being down. */
  invalidCredentials: boolean;
  /** Echoed back so a failed attempt does not make the user retype it. */
  identity: string;
};

export async function signInFormAction(
  _previous: SignInFormState | null,
  formData: FormData,
): Promise<SignInFormState> {
  const identity = String(formData.get("identity") ?? "");
  const result = await signInWithUsername(identity, String(formData.get("password") ?? ""));

  if (!result.ok) {
    return {
      error: result.error,
      // A service fault is not the user's input being wrong, so only a
      // rejected credential or a lockout marks the fields invalid.
      invalidCredentials: result.error === GENERIC_SIGN_IN_FAILURE || result.error === LOCKOUT_MESSAGE,
      identity,
    };
  }

  // §5.7: the password just checked out and Supabase Auth has already
  // minted a real session — exactly as before this feature existed. The
  // only new thing is deciding where that session is allowed to land. For
  // every user today (two_factor_on = false, every role's two_factor_mode =
  // 'off') requiresSecondFactor is false and this is a no-op: straight to
  // /app, unchanged.
  const user = await getCurrentUser();
  if (user && requiresSecondFactor(user) && !(await secondFactorAlreadyCleared(user.userId))) {
    await setFirstFactorCookie("password");
    redirect("/verify-2fa");
  }

  redirect(await afterSignInPath());
}
