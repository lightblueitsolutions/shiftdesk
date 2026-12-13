import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import type { EmailMessage } from "@/lib/email/resend";
import { emailShell } from "@/lib/email/template";

/**
 * Supabase Auth "Send Email" hook (decision #10, same design as QuDesk's D-0243). Supabase
 * still makes and checks every Auth code, but instead of mailing it through its own SMTP it
 * signs the payload (Standard Webhooks) and hands it to /api/auth/send-email, which sends it
 * through Resend with the app's own key (lib/email/resend.ts). Pure functions only, so they
 * are unit-tested without a network. Nothing here logs an address, a code or a body.
 */

export type HookHeaders = { id: string | null; timestamp: string | null; signature: string | null };

/** Five minutes either side, as the Standard Webhooks reference libraries allow. */
const TOLERANCE_SECONDS = 5 * 60;

/**
 * Checks a Standard Webhooks signature. `secret` is the value Supabase shows when the hook is
 * created ("v1,whsec_<base64>"); the "v1," and "whsec_" prefixes are optional here.
 */
export function verifyHookSignature(
  secret: string,
  headers: HookHeaders,
  body: string,
  nowSeconds: number,
): boolean {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) return false;
  const key = Buffer.from(secret.replace(/^v1,/, "").replace(/^whsec_/, ""), "base64");
  if (key.length === 0) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  // The header may carry several space-separated "v1,<base64>" signatures (key rotation).
  for (const part of signature.split(" ")) {
    const [version, value] = part.split(",", 2);
    if (version !== "v1" || !value) continue;
    const given = Buffer.from(value, "base64");
    if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
  }
  return false;
}

export type SendEmailHookPayload = {
  user?: { email?: string | null; new_email?: string | null };
  email_data?: { token?: string | null; token_new?: string | null; email_action_type?: string | null };
};

const EXPIRY_LINE = "It expires in 10 minutes.";
const IGNORE_LINE =
  "If you did not ask for it, ignore this email. Nobody from ShiftDesk will ever ask you for this code.";
const NOTICE_LINE = "If this was not you, tell your administrator at once.";

function codeEmail(to: string, subject: string, lead: string, code: string): EmailMessage {
  const html = emailShell(
    lead,
    `<p style="font-size:32px;font-weight:700;letter-spacing:6px;color:#1a1d23;margin:0 0 16px;">${code}</p>` +
      `<p style="margin:0 0 8px;">${EXPIRY_LINE}</p>` +
      `<p style="margin:0;">${IGNORE_LINE}</p>`,
  );
  return { to, subject, html };
}

function noticeEmail(to: string, subject: string, lead: string): EmailMessage {
  return { to, subject, html: emailShell(lead, `<p style="margin:0;">${NOTICE_LINE}</p>`) };
}

/** A code is digits only; anything else (a link hash, an empty field) is never put in a mail. */
function cleanCode(value: string | null | undefined): string | null {
  const v = (value ?? "").trim();
  return /^\d{4,10}$/.test(v) ? v : null;
}

const NOTICES: Record<string, [string, string]> = {
  password_changed_notification: ["ShiftDesk: your password was changed", "The password of your ShiftDesk account was changed."],
  email_changed_notification: ["ShiftDesk: your email address was changed", "The email address of your ShiftDesk account was changed."],
  phone_changed_notification: ["ShiftDesk: your phone number was changed", "The phone number of your ShiftDesk account was changed."],
  identity_linked_notification: ["ShiftDesk: a sign-in method was added", "A new sign-in method was added to your ShiftDesk account."],
  identity_unlinked_notification: ["ShiftDesk: a sign-in method was removed", "A sign-in method was removed from your ShiftDesk account."],
  mfa_factor_enrolled_notification: ["ShiftDesk: two-factor method added", "A two-factor method was added to your ShiftDesk account."],
  mfa_factor_unenrolled_notification: ["ShiftDesk: two-factor method removed", "A two-factor method was removed from your ShiftDesk account."],
};

export type BuildResult = { ok: true; emails: EmailMessage[] } | { ok: false; reason: string };

/**
 * Turns one hook payload into the emails to send. Every code email carries the code only,
 * never a link: mail scanners that open links can spend a one-time link before the person
 * does. The code is kept out of the subject, because the shared sender logs subjects.
 */
export function buildAuthEmails(payload: SendEmailHookPayload): BuildResult {
  const type = payload.email_data?.email_action_type ?? "";
  const email = (payload.user?.email ?? "").trim();
  const newEmail = (payload.user?.new_email ?? "").trim();
  const token = cleanCode(payload.email_data?.token);
  const tokenNew = cleanCode(payload.email_data?.token_new);

  switch (type) {
    case "magiclink":
    case "email":
    case "signup":
      if (!email || !token) return { ok: false, reason: "missing_fields" };
      return { ok: true, emails: [codeEmail(email, "ShiftDesk: your sign-in code", "Your ShiftDesk sign-in code is:", token)] };
    case "reauthentication":
      if (!email || !token) return { ok: false, reason: "missing_fields" };
      return { ok: true, emails: [codeEmail(email, "ShiftDesk: your confirmation code", "Your ShiftDesk confirmation code is:", token)] };
    case "invite":
      if (!email || !token) return { ok: false, reason: "missing_fields" };
      return {
        ok: true,
        emails: [codeEmail(email, "ShiftDesk: your first sign-in code", "Your ShiftDesk account is ready. Your first sign-in code is:", token)],
      };
    case "recovery":
      if (!email || !token) return { ok: false, reason: "missing_fields" };
      return { ok: true, emails: [codeEmail(email, "ShiftDesk: your password reset code", "Your ShiftDesk password reset code is:", token)] };
    case "email_change": {
      // Supabase's field names are reversed for backward compatibility: with Secure Email
      // Change on, `token` goes to the current address and `token_new` to the new one; with
      // it off there is one code, for the new address only.
      const subject = "ShiftDesk: confirm your email change";
      if (token && tokenNew && email && newEmail) {
        return {
          ok: true,
          emails: [
            codeEmail(email, subject, "To confirm the change of your ShiftDesk email address, enter this code:", token),
            codeEmail(newEmail, subject, "To confirm this new ShiftDesk email address, enter this code:", tokenNew),
          ],
        };
      }
      const only = token ?? tokenNew;
      const to = newEmail || email;
      if (!only || !to) return { ok: false, reason: "missing_fields" };
      return { ok: true, emails: [codeEmail(to, subject, "To confirm this new ShiftDesk email address, enter this code:", only)] };
    }
    default: {
      const notice = NOTICES[type];
      if (!notice) return { ok: false, reason: "unknown_type" };
      if (!email) return { ok: false, reason: "missing_fields" };
      return { ok: true, emails: [noticeEmail(email, notice[0], notice[1])] };
    }
  }
}
