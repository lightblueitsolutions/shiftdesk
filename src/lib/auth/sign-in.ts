"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { resolveSignInAccount } from "@/lib/auth/account-lookup";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type SignInResult = { ok: true } | { ok: false; error: string };

const GENERIC_SIGN_IN_FAILURE = "Sign-in details incorrect.";
const LOCKOUT_MESSAGE = "Too many attempts. Try again in 15 minutes.";

/** Failures in any 15-minute window before an identity is locked out (sign-in-flow-standard.md §2). */
const MAX_FAILURES_PER_15_MIN = 5;

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const identityKey = (identity: string) => sha256(identity.trim().toLowerCase());

async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

async function isLockedOut(admin: ReturnType<typeof createAdminClient>, key: string): Promise<boolean> {
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count } = await admin
    .from("sign_in_password_attempts")
    .select("id", { count: "exact", head: true })
    .eq("identity_hash", key)
    .gte("created_at", since);
  return (count ?? 0) >= MAX_FAILURES_PER_15_MIN;
}

async function recordFailure(admin: ReturnType<typeof createAdminClient>, key: string, ip: string | null) {
  await admin.from("sign_in_password_attempts").insert({ identity_hash: key, ip });
}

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
  const key = identityKey(trimmed);
  if (await isLockedOut(admin, key)) {
    return { ok: false, error: LOCKOUT_MESSAGE };
  }

  const account = await resolveSignInAccount(trimmed);
  if (!account) {
    await recordFailure(admin, key, await clientIp());
    return genericFailure;
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: account.email, password });
  if (error) {
    await recordFailure(admin, key, await clientIp());
    return genericFailure;
  }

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

  redirect("/app");
}
