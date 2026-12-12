import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";

import type { createAdminClient } from "@/lib/supabase/admin";

/** Failures in any 15-minute window before a key is locked out (sign-in-flow-standard.md §2). */
export const MAX_FAILURES_PER_KEY = 5;
/** Failures from one IP address in the same window, across every account (BUG-09). */
export const MAX_FAILURES_PER_IP = 30;
export const LOCKOUT_WINDOW_MINUTES = 15;

export const LOCKOUT_MESSAGE = "Too many attempts. Try again in 15 minutes.";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

/**
 * Lockout keys. The account key is what makes the lockout hold: a username,
 * its email and every way of typing its mobile number all resolve to the
 * same account, so they share one budget of tries (BUG-09). The typed-text
 * key still counts guesses at identities that match no account.
 */
export const lockoutKeys = {
  typed: (identity: string) => sha256(identity.trim().toLowerCase()),
  account: (userId: string) => sha256(`account:${userId}`),
  platform: (email: string) => sha256(`platform:${email.trim().toLowerCase()}`),
  // §5.7: a separate budget from the password one above, keyed by account,
  // for guessing an authenticator-app code or a backup code at the
  // /verify-2fa gate (register_password_attempt is a generic keyed-attempt
  // counter, despite the name — the email-code second factor has its own
  // per-challenge cap instead, see two_factor_login_challenges.attempts).
  twoFactor: (userId: string) => sha256(`2fa:${userId}`),
};

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Books this attempt against every key before the password is checked, in
 * one locked database call, so parallel requests can't all slip under the
 * limit. Returns the booked row ids, or null when the caller is locked out.
 * Throws if the booking itself fails: sign-in must fail closed.
 */
export async function bookPasswordAttempt(admin: Admin, keys: string[], ip: string | null): Promise<string[] | null> {
  const { data, error } = await admin.rpc("register_password_attempt", {
    p_keys: keys,
    p_ip: ip,
    p_max: MAX_FAILURES_PER_KEY,
    p_max_per_ip: MAX_FAILURES_PER_IP,
    p_window_minutes: LOCKOUT_WINDOW_MINUTES,
  });
  if (error) throw new Error(`Password lockout check failed: ${error.message}`);
  return data ?? null;
}

/** After a successful sign-in, stops this attempt counting as a failure. */
export async function clearPasswordAttempt(admin: Admin, ids: string[]): Promise<void> {
  await admin.rpc("clear_password_attempts", { p_ids: ids });
}
