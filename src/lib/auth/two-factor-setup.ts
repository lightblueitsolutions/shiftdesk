"use server";

import "server-only";

import { createHash, randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import QRCode from "qrcode";

import { getCurrentUser, requiresSecondFactor } from "@/lib/auth/session";
import { decryptTotpSecret, encryptTotpSecret } from "@/lib/auth/totp-crypto";
import { generateTotpSecretBase32, totpUri, verifyTotpCode } from "@/lib/auth/totp";
import { markSecondFactorCleared } from "@/lib/auth/two-factor";
import { createClient } from "@/lib/supabase/server";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

export type TotpSetupState =
  | { ok: true; base32: string; otpauthUri: string; qrDataUrl: string }
  | { ok: false; error: string };

/**
 * Starts (or restarts) authenticator-app setup for the signed-in user
 * (Settings > Change Password, §5.7). A fresh secret is generated every
 * time this is called — `begin_totp_setup` resets `two_factor_totp_confirmed_at`
 * to null in the same statement, so a half-finished setup can never be left
 * confirmed under a secret the user never actually saved.
 *
 * The secret is encrypted before it is stored (users.two_factor_totp_secret —
 * see totp-crypto.ts); the plaintext returned here exists only for this one
 * response, to render the QR code and text secret, and is never written
 * anywhere unencrypted.
 */
export async function startTotpSetupAction(): Promise<TotpSetupState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  if (user.twoFactor.mode === "off") {
    return { ok: false, error: "Two-factor authentication is not enabled for your role." };
  }

  const base32 = generateTotpSecretBase32();
  const supabase = await createClient();
  const { error } = await supabase.rpc("begin_totp_setup", { p_secret_encrypted: encryptTotpSecret(base32) });
  if (error) {
    return { ok: false, error: `Could not start setup: ${error.message}` };
  }

  const otpauthUri = totpUri(base32, `${user.username}@ShiftDesk`);
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, { margin: 1, width: 220 });
  return { ok: true, base32, otpauthUri, qrDataUrl };
}

export type ConfirmTotpState = { ok: true } | { ok: false; error: string };

export async function confirmTotpSetupAction(_previous: ConfirmTotpState | null, formData: FormData): Promise<ConfirmTotpState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) {
    return { ok: false, error: "Enter the 6-digit code from your authenticator app." };
  }

  const supabase = await createClient();
  const { data: row, error: readError } = await supabase
    .from("users")
    .select("two_factor_totp_secret")
    .eq("id", user.userId)
    .maybeSingle();
  if (readError || !row?.two_factor_totp_secret) {
    return { ok: false, error: "Start setup again before confirming a code." };
  }

  const secret = decryptTotpSecret(row.two_factor_totp_secret);
  if (!verifyTotpCode(secret, code)) {
    return { ok: false, error: "That code is not right. Check your authenticator app and try again." };
  }

  const { error } = await supabase.rpc("confirm_totp_setup");
  if (error) {
    return { ok: false, error: `Could not confirm setup: ${error.message}` };
  }

  // Confirming the code the user just read off their own authenticator app
  // IS clearing a second factor for this sign-in, whether this ran from the
  // account-settings screen or from the /verify-2fa gate during first-time
  // mandatory-role setup — so mark it here rather than make every caller
  // remember to.
  if (requiresSecondFactor(user)) {
    await markSecondFactorCleared(user.userId, user.entity.id, { remember: false, rememberDays: 0 });
  }

  revalidatePath("/change-password");
  return { ok: true };
}

export type DisableTwoFactorState = { ok: true } | { ok: false; error: string };

export async function disableTwoFactorSelfAction(): Promise<DisableTwoFactorState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const supabase = await createClient();
  const { error } = await supabase.rpc("disable_two_factor_self");
  if (error) {
    return { ok: false, error: `Could not turn off two-factor authentication: ${error.message}` };
  }

  revalidatePath("/change-password");
  return { ok: true };
}

export type BackupCodesState = { ok: true; codes: string[] } | { ok: false; error: string };

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I — read aloud or typed by hand
const BACKUP_CODE_COUNT = 10;
const BACKUP_CODE_LENGTH = 10;

function randomBackupCode(): string {
  let out = "";
  for (let i = 0; i < BACKUP_CODE_LENGTH; i++) out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

/**
 * Generates a fresh set of backup codes for the signed-in Super Admin
 * (is_entity_admin, per Part 1's migration header). Shown once, in plaintext,
 * in this one response; only their sha256 hashes are stored.
 *
 * Lifecycle: generating a new set deletes every row of the old one —
 * consumed or not — rather than marking it consumed. There is nothing to
 * audit about an unused backup code beyond "a newer set replaced it", and
 * keeping consumed rows around forever would just grow a table nobody reads.
 */
export async function generateBackupCodesAction(): Promise<BackupCodesState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!user.isEntityAdmin) {
    return { ok: false, error: "Backup codes are only available to a Super Admin." };
  }

  const supabase = await createClient();
  const { error: deleteError } = await supabase.from("two_factor_backup_codes").delete().eq("user_id", user.userId);
  if (deleteError) {
    return { ok: false, error: `Could not clear the old codes: ${deleteError.message}` };
  }

  const codes = Array.from({ length: BACKUP_CODE_COUNT }, randomBackupCode);
  const { error: insertError } = await supabase.from("two_factor_backup_codes").insert(
    codes.map((code) => ({
      entity_id: user.entity.id,
      user_id: user.userId,
      code_hash: sha256(code),
    })),
  );
  if (insertError) {
    return { ok: false, error: `Could not save the new codes: ${insertError.message}` };
  }

  revalidatePath("/change-password");
  return { ok: true, codes };
}
