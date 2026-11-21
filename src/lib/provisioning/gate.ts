import "server-only";

import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";

import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The hidden tenant-provisioning page and its gate.
 *
 * The path is deliberately unguessable and linked from nowhere (no nav, no
 * footer, no sitemap). Obscurity is not the protection, though: every step
 * past the first needs a one-time code sent to the platform admin inbox, then
 * the verification passphrase, both checked server-side against a hashed,
 * single-use row in `provisioning_challenges`.
 */
export const PROVISION_PATH = "/k/7f3qz";

/** Only this address ever receives a code. Any other address gets the same screen and no email. */
export const PROVISION_ADMIN_EMAIL = (process.env.PROVISION_ADMIN_EMAIL ?? "admin@shiftdesk.in").toLowerCase();

/**
 * SHA-256 of the verification passphrase. The phrase itself is never in the
 * repository; an env var can replace the hash without a code change.
 */
const PASSPHRASE_SHA256 =
  process.env.PROVISION_PASSPHRASE_SHA256 ?? "d33273d13b0621ba96e1ac9a303089a29bef99d1ec017fe6813b42798d237976";

const COOKIE = "sd_kx";
export const OTP_TTL_MINUTES = 10;
export const SESSION_TTL_MINUTES = 30;
export const MAX_OTP_ATTEMPTS = 5;
/** Platform-wide cap on codes issued, so the page can't be used to flood the admin inbox. */
export const MAX_CHALLENGES_PER_15_MIN = 5;

export const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

export function passphraseMatches(input: string): boolean {
  const a = Buffer.from(sha256(input), "hex");
  const b = Buffer.from(PASSPHRASE_SHA256, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function sixDigitCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function setGateCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: PROVISION_PATH,
    maxAge: SESSION_TTL_MINUTES * 60,
  });
}

export async function clearGateCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", { httpOnly: true, path: PROVISION_PATH, maxAge: 0 });
}

export async function requestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return {
    ip: forwarded || h.get("x-real-ip") || null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  };
}

export type GateStage = "email" | "otp" | "passphrase" | "details";

export type Challenge = {
  id: string;
  email: string;
  otpHash: string;
  otpAttempts: number;
  stage: GateStage;
};

/**
 * The browser's current challenge, or null when there is none or it has been
 * burned, consumed or has expired. The stage is derived from the row, never
 * from anything the browser sends.
 */
export async function currentChallenge(): Promise<Challenge | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  const admin = createAdminClient();
  const { data } = await admin
    .from("provisioning_challenges")
    .select("id, email, otp_hash, otp_attempts, otp_verified_at, passphrase_verified_at, burned_at, consumed_at, expires_at, created_at")
    .eq("session_hash", sha256(token))
    .maybeSingle();
  if (!data || data.burned_at || data.consumed_at) return null;

  const now = Date.now();
  if (new Date(data.expires_at).getTime() < now) return null;

  const stage: GateStage = data.passphrase_verified_at ? "details" : data.otp_verified_at ? "passphrase" : "otp";
  return { id: data.id, email: data.email, otpHash: data.otp_hash, otpAttempts: data.otp_attempts, stage };
}
