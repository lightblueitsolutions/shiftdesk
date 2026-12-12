"use server";

import "server-only";

import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getCurrentUser, requiresSecondFactor } from "@/lib/auth/session";
import { decryptTotpSecret } from "@/lib/auth/totp-crypto";
import { verifyTotpCode } from "@/lib/auth/totp";
import { allowedSecondFactorMethods, readFirstFactor } from "@/lib/auth/two-factor-policy";
import { markSecondFactorCleared } from "@/lib/auth/two-factor";
import { bookPasswordAttempt, clearPasswordAttempt, clientIp, LOCKOUT_MESSAGE, lockoutKeys } from "@/lib/auth/lockout";
import { sendEmail } from "@/lib/email/resend";
import { emailShell } from "@/lib/email/template";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { afterSignInPath } from "@/lib/auth/return-to";

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const sixDigitCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");

const CHALLENGE_COOKIE = "sd_2fa_email_challenge";
const OTP_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;

export type SendEmailState = { ok: true; lastSentAt: number } | { ok: false; error: string };

export async function sendSecondFactorEmailAction(): Promise<SendEmailState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const firstFactor = await readFirstFactor();
  if (!allowedSecondFactorMethods(user, firstFactor).includes("email")) {
    return { ok: false, error: "An email code is not available for this sign-in." };
  }

  const supabase = await createClient();
  const code = sixDigitCode();
  const token = randomBytes(32).toString("base64url");

  const { error } = await supabase.from("two_factor_login_challenges").insert({
    entity_id: user.entity.id,
    user_id: user.userId,
    code_hash: sha256(code),
    session_hash: sha256(token),
    expires_at: new Date(Date.now() + OTP_TTL_MINUTES * 60_000).toISOString(),
  });
  if (error) {
    return { ok: false, error: "Could not send the code. Please try again." };
  }

  const jar = await cookies();
  jar.set(CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: OTP_TTL_MINUTES * 60,
  });

  // The user's own email is already readable to them under RLS (users_select).
  const { data: row } = await supabase.from("users").select("email").eq("id", user.userId).maybeSingle();
  if (row?.email) {
    await sendEmail({
      to: row.email,
      subject: `Your ShiftDesk sign-in code: ${code}`,
      html: emailShell(
        "Your one-time password",
        `<p>Your code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#1a1d23;">${code}</p>
         <p>It works for ${OTP_TTL_MINUTES} minutes.</p>`,
      ),
    });
  }

  return { ok: true, lastSentAt: Date.now() };
}

export type VerifySecondFactorState = { ok: true } | { ok: false; error: string };

export async function verifySecondFactorAction(
  _previous: VerifySecondFactorState | null,
  formData: FormData,
): Promise<VerifySecondFactorState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  if (!requiresSecondFactor(user)) redirect("/app");

  const method = String(formData.get("method") ?? "");
  const remember = formData.get("remember") === "on";
  const supabase = await createClient();

  // §5.7: the authenticator-app and backup-code checks below are a straight
  // comparison with no challenge row of their own to carry an attempt
  // counter (unlike the email code, which has one per-challenge via
  // two_factor_login_challenges.attempts) — so they share the same booked,
  // account-keyed attempt budget the password form uses, under its own key,
  // before the guess is even looked at.
  if (method === "authenticator" || method === "backup") {
    const admin = createAdminClient();
    const booked = await bookPasswordAttempt(admin, [lockoutKeys.twoFactor(user.userId)], await clientIp());
    if (!booked) return { ok: false, error: LOCKOUT_MESSAGE };

    if (method === "authenticator") {
      const code = String(formData.get("code") ?? "").replace(/\D/g, "");
      const { data: row } = await supabase.from("users").select("two_factor_totp_secret").eq("id", user.userId).maybeSingle();
      if (!row?.two_factor_totp_secret || !verifyTotpCode(decryptTotpSecret(row.two_factor_totp_secret), code)) {
        return { ok: false, error: "That code is not right. Check your authenticator app and try again." };
      }
    } else {
      if (!user.isEntityAdmin) {
        return { ok: false, error: "Backup codes are only available to a Super Admin." };
      }
      const raw = String(formData.get("code") ?? "").trim().toUpperCase();
      if (!raw) return { ok: false, error: "Enter a backup code." };
      const { data: rows } = await supabase
        .from("two_factor_backup_codes")
        .select("id, code_hash, used_at")
        .eq("user_id", user.userId)
        .is("used_at", null);
      const hash = sha256(raw);
      const match = (rows ?? []).find((r) => r.code_hash === hash);
      if (!match) {
        return { ok: false, error: "That backup code is not valid or was already used." };
      }
      await supabase.from("two_factor_backup_codes").update({ used_at: new Date().toISOString() }).eq("id", match.id);
    }

    await clearPasswordAttempt(admin, booked);
  } else if (method === "email") {
    const firstFactor = await readFirstFactor();
    if (!allowedSecondFactorMethods(user, firstFactor).includes("email")) {
      return { ok: false, error: "An email code is not available for this sign-in." };
    }
    const jar = await cookies();
    const token = jar.get(CHALLENGE_COOKIE)?.value;
    if (!token) {
      return { ok: false, error: "That code has expired. Ask for a new one." };
    }
    const { data: challenge } = await supabase
      .from("two_factor_login_challenges")
      .select("id, code_hash, user_id, burned_at, consumed_at, expires_at")
      .eq("session_hash", sha256(token))
      .maybeSingle();
    if (
      !challenge ||
      challenge.user_id !== user.userId ||
      challenge.burned_at ||
      challenge.consumed_at ||
      new Date(challenge.expires_at).getTime() < Date.now()
    ) {
      return { ok: false, error: "That code has expired. Ask for a new one." };
    }

    const { data: spent } = await supabase.rpc("consume_two_factor_login_attempt", {
      p_challenge_id: challenge.id,
      p_max: MAX_ATTEMPTS,
    });
    const guess = spent?.[0];
    const code = String(formData.get("code") ?? "").replace(/\D/g, "");
    if (!guess || code.length !== 6 || sha256(code) !== guess.code_hash) {
      return { ok: false, error: "That code is not right. Check the email and try again." };
    }
    await supabase.from("two_factor_login_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", challenge.id);
  } else {
    return { ok: false, error: "Choose how you want to verify." };
  }

  await markSecondFactorCleared(user.userId, user.entity.id, { remember, rememberDays: user.twoFactor.rememberDays });
  redirect(await afterSignInPath());
}
