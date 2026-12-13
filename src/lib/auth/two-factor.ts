import "server-only";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";

import { sha256 } from "@/lib/auth/totp-crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Second-factor "already cleared" state (§5.7).
 *
 * Two different cookies, matching two different questions:
 *
 *   - SESSION_COOKIE: "has *this* sign-in already cleared its second
 *     factor?" Capped at 24h and cleared on sign-out, so a fresh sign-in
 *     after signing out always asks again.
 *   - REMEMBER_COOKIE: "remember this computer" — survives across future
 *     sign-ins, for up to `roles.two_factor_remember_days` days. A role set
 *     to 0 days never gets one of these written at all.
 *
 * Both follow the sign_in_otp_challenges shape: a random token lives in the
 * cookie, only its sha256 lives in the database, and a match is a yes/no —
 * nothing here can be turned back into a usable token by reading the table.
 */

const SESSION_COOKIE = "sd_2fa_verified";
const REMEMBER_COOKIE = "sd_2fa_remember";
const SESSION_VERIFICATION_HOURS = 24;

function newToken(): string {
  return randomBytes(32).toString("base64url");
}

async function admin() {
  return createAdminClient();
}

/** True if this browser already cleared a second factor for this sign-in, or has a valid remember-this-computer cookie for `userId`. */
export async function secondFactorAlreadyCleared(userId: string): Promise<boolean> {
  const jar = await cookies();
  const db = await admin();

  const sessionToken = jar.get(SESSION_COOKIE)?.value;
  if (sessionToken) {
    const { data } = await db
      .from("two_factor_session_verifications")
      .select("id, user_id, expires_at")
      .eq("token_hash", sha256(sessionToken))
      .maybeSingle();
    if (data && data.user_id === userId && new Date(data.expires_at).getTime() > Date.now()) return true;
  }

  const rememberToken = jar.get(REMEMBER_COOKIE)?.value;
  if (rememberToken) {
    const { data } = await db
      .from("two_factor_remembered_devices")
      .select("id, user_id, expires_at")
      .eq("device_hash", sha256(rememberToken))
      .maybeSingle();
    if (data && data.user_id === userId && new Date(data.expires_at).getTime() > Date.now()) return true;
  }

  return false;
}

/**
 * LBIT v6.1 §22.2: true only when this browser cleared a second factor for `userId` within the
 * last `minutes` — a fresh step, as connecting an AI app needs. A remembered computer does not
 * count.
 */
export async function secondFactorClearedWithin(userId: string, minutes: number): Promise<boolean> {
  const jar = await cookies();
  const sessionToken = jar.get(SESSION_COOKIE)?.value;
  if (!sessionToken) return false;
  const db = await admin();
  const { data } = await db
    .from("two_factor_session_verifications")
    .select("user_id, created_at, expires_at")
    .eq("token_hash", sha256(sessionToken))
    .maybeSingle();
  if (!data || data.user_id !== userId) return false;
  const now = Date.now();
  return new Date(data.expires_at).getTime() > now && now - new Date(data.created_at).getTime() < minutes * 60_000;
}

/**
 * Called once the second factor (TOTP code, email code, or backup code) has
 * just been verified. Always marks this sign-in as cleared; additionally
 * writes a long-lived remembered-device row when the user asked to be
 * remembered and the role allows it (`rememberDays > 0`).
 */
export async function markSecondFactorCleared(
  userId: string,
  entityId: string,
  options: { remember: boolean; rememberDays: number },
): Promise<void> {
  const jar = await cookies();
  const db = await admin();
  const secure = process.env.NODE_ENV === "production";

  const sessionToken = newToken();
  const sessionExpires = new Date(Date.now() + SESSION_VERIFICATION_HOURS * 60 * 60_000);
  await db.from("two_factor_session_verifications").insert({
    entity_id: entityId,
    user_id: userId,
    token_hash: sha256(sessionToken),
    expires_at: sessionExpires.toISOString(),
  });
  jar.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_VERIFICATION_HOURS * 60 * 60,
  });

  if (options.remember && options.rememberDays > 0) {
    const rememberToken = newToken();
    const rememberExpires = new Date(Date.now() + options.rememberDays * 24 * 60 * 60_000);
    await db.from("two_factor_remembered_devices").insert({
      entity_id: entityId,
      user_id: userId,
      device_hash: sha256(rememberToken),
      expires_at: rememberExpires.toISOString(),
    });
    jar.set(REMEMBER_COOKIE, rememberToken, {
      httpOnly: true,
      secure,
      sameSite: "strict",
      path: "/",
      maxAge: options.rememberDays * 24 * 60 * 60,
    });
  }
}

/** Sign-out must clear both — an old session-verified cookie should never outlive the session it belonged to. */
export async function clearTwoFactorSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}
