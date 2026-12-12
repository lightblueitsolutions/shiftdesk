import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Application-layer encryption for `users.two_factor_totp_secret` (§5.7).
 *
 * Part 1's migration (20261212100000_two_factor_sign_in_part1.sql) is explicit
 * that this column must never hold a real TOTP secret in plaintext. pgcrypto
 * is not installed on this project, so rather than add an extension this
 * encrypts/decrypts in application code with AES-256-GCM, keyed by
 * `TOTP_ENCRYPTION_KEY` — a server-only environment variable, never sent to
 * the browser, never checked into the repository.
 *
 * `TOTP_ENCRYPTION_KEY` must be a 32-byte key, given as 64 hex characters or
 * standard base64. It needs adding in Vercel's project environment
 * variables; it is not something this codebase can set for itself. Generate
 * one with `openssl rand -hex 32`.
 *
 * The stored value is `v1:<iv>:<authTag>:<ciphertext>`, all four fields
 * base64url, so a future key rotation can add a `v2:` prefix without
 * breaking rows already written under `v1:`.
 */

const ALGO = "aes-256-gcm";
const VERSION = "v1";

function loadKey(): Buffer {
  const raw = process.env.TOTP_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "TOTP_ENCRYPTION_KEY is not set. It is required to encrypt or decrypt a two-factor authenticator secret.",
    );
  }
  const trimmed = raw.trim();
  const buf = /^[0-9a-fA-F]{64}$/.test(trimmed) ? Buffer.from(trimmed, "hex") : Buffer.from(trimmed, "base64");
  if (buf.length !== 32) {
    throw new Error("TOTP_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars, or base64).");
  }
  return buf;
}

export function encryptTotpSecret(plaintext: string): string {
  const key = loadKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64url"), authTag.toString("base64url"), ciphertext.toString("base64url")].join(":");
}

export function decryptTotpSecret(stored: string): string {
  const parts = stored.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Unrecognised two-factor secret format.");
  }
  const [, ivPart, tagPart, dataPart] = parts;
  const key = loadKey();
  const iv = Buffer.from(ivPart, "base64url");
  const authTag = Buffer.from(tagPart, "base64url");
  const ciphertext = Buffer.from(dataPart, "base64url");
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

/** For hashing a random token into a lookup key — remembered-device and session-verification cookies alike. */
export const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
