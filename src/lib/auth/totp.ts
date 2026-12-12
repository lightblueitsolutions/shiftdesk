import "server-only";

import { Secret, TOTP } from "otpauth";

/**
 * TOTP (authenticator app) setup and verification (§5.7).
 *
 * `otpauth` was picked because it has no dependency on Node's deprecated
 * `Buffer` globals in the browser bundle and this project had no existing
 * otplib/speakeasy-style dependency to reuse (checked package.json first).
 * Nothing here is imported from a Client Component — secrets never leave
 * the server except as the one-time QR code / text shown during setup.
 */

const ISSUER = "ShiftDesk";

export function generateTotpSecretBase32(): string {
  return new Secret({ size: 20 }).base32;
}

/** Builds the `otpauth://` URI for the QR code, labelled with the account's own identity. */
export function totpUri(base32Secret: string, accountLabel: string): string {
  const totp = new TOTP({
    issuer: ISSUER,
    label: accountLabel,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(base32Secret),
  });
  return totp.toString();
}

/**
 * Checks a 6-digit code against a secret, allowing one period of clock drift
 * either side (`window: 1`). Returns whether it matched — never which delta.
 */
export function verifyTotpCode(base32Secret: string, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const totp = new TOTP({
    issuer: ISSUER,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(base32Secret),
  });
  const delta = TOTP.validate({ token: code, secret: totp.secret, window: 1, algorithm: "SHA1", digits: 6, period: 30 });
  return delta !== null;
}
