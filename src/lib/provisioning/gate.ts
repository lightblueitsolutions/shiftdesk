import "server-only";

import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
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

/**
 * Only this address ever receives a code. Any other address gets the same
 * screen and no email. No default (BUG-23): unset, the page is a 404.
 */
export function provisionAdminEmail(): string | null {
  return process.env.PROVISION_ADMIN_EMAIL?.trim().toLowerCase() || null;
}

/**
 * The verification passphrase is never in the repository, and since BUG-23
 * neither is any hash of it: the old hard-coded SHA-256 fallback was public
 * and, being fast and unsalted, crackable offline.
 *
 * Preferred: PROVISION_PASSPHRASE_SCRYPT = "<salt hex>:<key hex>", from
 * `node scripts/hash-passphrase.mjs`. Still accepted until it is replaced:
 * PROVISION_PASSPHRASE_SHA256 (hex). Neither set: nothing matches.
 */
type Verifier = { kind: "scrypt"; salt: Buffer; key: Buffer } | { kind: "sha256"; digest: Buffer };

function passphraseVerifier(): Verifier | null {
  const scrypt = process.env.PROVISION_PASSPHRASE_SCRYPT?.trim();
  if (scrypt) {
    const [salt, key] = scrypt.split(":");
    if (salt && key && /^[0-9a-f]+$/i.test(salt) && /^[0-9a-f]{64,}$/i.test(key)) {
      return { kind: "scrypt", salt: Buffer.from(salt, "hex"), key: Buffer.from(key, "hex") };
    }
    return null;
  }
  const sha = process.env.PROVISION_PASSPHRASE_SHA256?.trim();
  if (sha && /^[0-9a-f]{64}$/i.test(sha)) return { kind: "sha256", digest: Buffer.from(sha, "hex") };
  return null;
}

/** Both settings present: otherwise the page and its actions refuse everything. */
export function provisioningConfigured(): boolean {
  return provisionAdminEmail() !== null && passphraseVerifier() !== null;
}

const COOKIE = "sd_kx";
export const OTP_TTL_MINUTES = 10;
export const SESSION_TTL_MINUTES = 30;
export const MAX_OTP_ATTEMPTS = 5;
/**
 * Codes issued per IP address in 15 minutes (BUG-23b). A platform-wide cap
 * of 5 let anyone lock the real admin out by requesting codes themselves.
 */
export const MAX_CHALLENGES_PER_IP_15_MIN = 5;
/** Platform-wide backstop, so the page can't be used to flood the admin inbox. */
export const MAX_CHALLENGES_PER_HOUR = 50;

export const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

export function passphraseMatches(input: string): boolean {
  const v = passphraseVerifier();
  if (!v) return false;
  if (v.kind === "scrypt") {
    const got = scryptSync(input, v.salt, v.key.length);
    return timingSafeEqual(got, v.key);
  }
  const got = Buffer.from(sha256(input), "hex");
  return got.length === v.digest.length && timingSafeEqual(got, v.digest);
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
  if (!provisioningConfigured()) return null;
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
