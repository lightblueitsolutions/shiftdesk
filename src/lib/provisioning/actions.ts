"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";

import { APP_URL } from "@/lib/brand";
import { formatInstantDateTime } from "@/lib/dates";
import { sendEmail } from "@/lib/email/resend";
import { emailShell } from "@/lib/email/template";
import {
  MAX_CHALLENGES_PER_HOUR,
  MAX_CHALLENGES_PER_IP_15_MIN,
  MAX_OTP_ATTEMPTS,
  OTP_TTL_MINUTES,
  SESSION_TTL_MINUTES,
  clearGateCookie,
  currentChallenge,
  newSessionToken,
  passphraseMatches,
  provisionAdminEmail,
  provisioningConfigured,
  requestMeta,
  setGateCookie,
  sha256,
  sixDigitCode,
} from "@/lib/provisioning/gate";
import { createAdminClient } from "@/lib/supabase/admin";
import { usernameTaken } from "@/lib/users/rules";

export type GateState = { error?: string; done?: boolean } | null;

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const istStamp = (d = new Date()) => `${formatInstantDateTime(d, "Asia/Kolkata")} IST`;

// ---------------------------------------------------------------------------
// Step 1 — email, then code
// ---------------------------------------------------------------------------

/**
 * Issues a code. Every address gets the same response and the same next
 * screen, so the page never confirms which address is the admin's; only
 * the configured admin address (PROVISION_ADMIN_EMAIL) actually receives an email.
 */
export async function requestCodeAction(_p: GateState, formData: FormData): Promise<GateState> {
  const adminEmail = provisionAdminEmail();
  if (!adminEmail || !provisioningConfigured()) return { error: "Verification is not available." };

  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  if (!z.string().email().safeParse(email).success) return { error: "Enter an email address." };

  const admin = createAdminClient();
  const code = sixDigitCode();
  const token = newSessionToken();
  const meta = await requestMeta();

  // BUG-23b: throttle per IP, so a stranger can't use up the admin's codes,
  // with a higher platform-wide cap as a backstop for the inbox.
  const [{ count: fromIp }, { count: lastHour }] = await Promise.all([
    meta.ip
      ? admin
          .from("provisioning_challenges")
          .select("id", { count: "exact", head: true })
          .eq("ip", meta.ip)
          .gte("created_at", new Date(Date.now() - 15 * 60_000).toISOString())
      : Promise.resolve({ count: 0 }),
    admin
      .from("provisioning_challenges")
      .select("id", { count: "exact", head: true })
      .gte("created_at", new Date(Date.now() - 60 * 60_000).toISOString()),
  ]);
  const throttled = (fromIp ?? 0) >= MAX_CHALLENGES_PER_IP_15_MIN || (lastHour ?? 0) >= MAX_CHALLENGES_PER_HOUR;

  if (!throttled) {
    await admin.from("provisioning_challenges").insert({
      email,
      // A non-admin address gets a hash of a code nobody was sent.
      otp_hash: sha256(email === adminEmail ? code : sixDigitCode() + newSessionToken()),
      session_hash: sha256(token),
      ip: meta.ip,
      user_agent: meta.userAgent,
      expires_at: new Date(Date.now() + OTP_TTL_MINUTES * 60_000).toISOString(),
    });

    if (email === adminEmail) {
      await sendEmail({
        to: adminEmail,
        subject: `Your verification code: ${code}`,
        html: emailShell(
          "Verification code",
          `<p>Your code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#1a1d23;">${code}</p>
           <p>It expires in ${OTP_TTL_MINUTES} minutes. Requested ${esc(istStamp())}${meta.ip ? ` from ${esc(meta.ip)}` : ""}.</p>
           <p>If you didn't request this, ignore it.</p>`,
        ),
      });
    }
  }

  await setGateCookie(token);
  return { done: true };
}

export async function verifyCodeAction(_p: GateState, formData: FormData): Promise<GateState> {
  const challenge = await currentChallenge();
  if (!challenge || challenge.stage !== "otp") return { error: "That code didn't work." };

  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  const admin = createAdminClient();

  // Spend the guess atomically before comparing, then claim the success
  // atomically (BUG-03): the old read-compare-write let parallel requests
  // each get a free guess.
  const { data: spent } = await admin.rpc("consume_provisioning_attempt", {
    p_challenge_id: challenge.id,
    p_max: MAX_OTP_ATTEMPTS,
  });
  const guess = spent?.[0];
  if (!guess) {
    await clearGateCookie();
    return { error: "That code didn't work." };
  }

  if (code.length !== 6 || sha256(code) !== guess.otp_hash) {
    if (guess.attempts >= MAX_OTP_ATTEMPTS) await clearGateCookie();
    return { error: "That code didn't work." };
  }

  const { data: claimed } = await admin.rpc("claim_provisioning_otp", {
    p_challenge_id: challenge.id,
    p_session_minutes: SESSION_TTL_MINUTES,
  });
  if (!claimed) return { error: "That code didn't work." };
  return { done: true };
}

export async function startOverAction(): Promise<void> {
  await clearGateCookie();
}

// ---------------------------------------------------------------------------
// Step 2 — passphrase
// ---------------------------------------------------------------------------

/**
 * One try. A wrong passphrase — even one character off, even from Ibrahim —
 * burns the session (back to the email step) and emails the admin inbox at
 * once. The error shown says nothing about what was expected.
 */
export async function verifyPassphraseAction(_p: GateState, formData: FormData): Promise<GateState> {
  const challenge = await currentChallenge();
  if (!challenge || challenge.stage !== "passphrase") return { error: "Verification failed." };

  const input = String(formData.get("passphrase") ?? "");
  const admin = createAdminClient();

  // One try per challenge, claimed before the comparison (BUG-03): parallel
  // requests could otherwise each test a passphrase before the burn landed.
  const { data: claimed } = await admin.rpc("claim_provisioning_passphrase_try", { p_challenge_id: challenge.id });
  if (!claimed) {
    await clearGateCookie();
    return { error: "Verification failed." };
  }

  if (passphraseMatches(input)) {
    await admin
      .from("provisioning_challenges")
      .update({ passphrase_verified_at: new Date().toISOString() })
      .eq("id", challenge.id);
    return { done: true };
  }

  await admin.from("provisioning_challenges").update({ burned_at: new Date().toISOString() }).eq("id", challenge.id);
  await clearGateCookie();

  const meta = await requestMeta();
  await sendEmail({
    // currentChallenge() is null unless the admin address is set.
    to: provisionAdminEmail()!,
    subject: "Urgent: passphrase attempt",
    html: emailShell(
      "Urgent: someone is trying to enter the passphrase",
      `<p>An incorrect verification passphrase was just entered on the tenant onboarding page. The attempt was blocked and the session was ended.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;margin-top:8px;">
         <tr><td style="padding:2px 12px 2px 0;color:#8490a4;">Time</td><td>${esc(istStamp())}</td></tr>
         <tr><td style="padding:2px 12px 2px 0;color:#8490a4;">IP address</td><td>${esc(meta.ip ?? "unknown")}</td></tr>
         <tr><td style="padding:2px 12px 2px 0;color:#8490a4;">Browser</td><td>${esc(meta.userAgent ?? "unknown")}</td></tr>
         <tr><td style="padding:2px 12px 2px 0;color:#8490a4;">Code sent to</td><td>${esc(challenge.email)}</td></tr>
       </table>
       <p style="margin-top:16px;">Whoever this was had already entered a code sent to this inbox. If it wasn't you, secure this mailbox now.</p>`,
    ),
  });

  return { error: "Verification failed." };
}

// ---------------------------------------------------------------------------
// Steps 3–6 — create the tenant
// ---------------------------------------------------------------------------

const tenantSchema = z.object({
  entityName: z.string().trim().min(2, "Enter the organisation's full name.").max(200),
  branchName: z.string().trim().min(2, "Enter the branch's full name.").max(120),
  adminName: z.string().trim().min(2, "Enter the super admin's full name.").max(120),
  adminEmail: z.string().trim().toLowerCase().email("Enter a valid email address.").max(200),
  tier: z.enum(["desk", "ward", "campus", "enterprise"]),
  modules: z.array(z.string().regex(/^[a-z_]{3,40}$/)).min(1, "Grant at least one module."),
  rate: z.coerce.number({ message: "Enter the agreed monthly rate." }).min(0, "Enter the agreed monthly rate.").max(10_000_000),
});

export type CreateTenantState =
  | null
  | { ok: false; error: string; fields?: Record<string, string> }
  | {
      ok: true;
      orgId: number;
      entityName: string;
      adminEmail: string;
      username: string;
      temporaryPassword: string;
      loginUrl: string;
      welcomeEmailSent: boolean;
    };

/** 12 characters from an alphabet without look-alikes, always with a letter and a digit. */
function generatePassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  const chars = [letters[randomInt(letters.length)], digits[randomInt(digits.length)]];
  while (chars.length < 12) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** Usernames can't hold '@', so the super admin gets one from their email; they can also sign in with the email itself. */
async function freeUsername(admin: ReturnType<typeof createAdminClient>, email: string): Promise<string> {
  let base = email.split("@")[0].replace(/[^A-Za-z0-9._-]/g, "").replace(/^[^A-Za-z0-9]+/, "").slice(0, 28).toLowerCase();
  if (base.length < 3) base = `admin${base}`;
  if (!(await usernameTaken(admin, base))) return base;
  for (let i = 0; i < 20; i++) {
    const candidate = `${base.slice(0, 26)}${randomInt(10, 9999)}`;
    if (!(await usernameTaken(admin, candidate))) return candidate;
  }
  throw new Error("Could not find a free username.");
}

function shortBranchName(full: string): string {
  if (full.length <= 30) return full;
  const cut = full.slice(0, 30);
  const space = cut.lastIndexOf(" ");
  return (space > 10 ? cut.slice(0, space) : cut).trim();
}

export async function createTenantAction(_p: CreateTenantState, formData: FormData): Promise<CreateTenantState> {
  const challenge = await currentChallenge();
  if (!challenge || challenge.stage !== "details") {
    return { ok: false, error: "This session has ended. Start again." };
  }

  const parsed = tenantSchema.safeParse({
    entityName: formData.get("entityName"),
    branchName: formData.get("branchName"),
    adminName: formData.get("adminName"),
    adminEmail: formData.get("adminEmail"),
    tier: formData.get("tier"),
    modules: formData.getAll("modules").map(String),
    rate: String(formData.get("rate") ?? "").replace(/[₹,\s]/g, "") || undefined,
  });
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (key && !(key in fields)) fields[key] = issue.message;
    }
    return { ok: false, error: "Check the highlighted fields.", fields };
  }
  const v = parsed.data;
  const admin = createAdminClient();

  // The same email can't be a second login anywhere on the platform.
  const { count: emailInUse } = await admin
    .from("users")
    .select("id", { count: "exact", head: true })
    .ilike("email", v.adminEmail.replace(/[\\%_]/g, "\\$&"));
  if ((emailInUse ?? 0) > 0) {
    return { ok: false, error: "Check the highlighted fields.", fields: { adminEmail: "That email already has a ShiftDesk login." } };
  }

  const username = await freeUsername(admin, v.adminEmail);
  const temporaryPassword = generatePassword();

  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: v.adminEmail,
    password: temporaryPassword,
    email_confirm: true,
  });
  if (authError || !created.user) {
    const taken = authError?.message?.toLowerCase().includes("already");
    return taken
      ? { ok: false, error: "Check the highlighted fields.", fields: { adminEmail: "That email already has a ShiftDesk login." } }
      : { ok: false, error: `Could not create the sign-in account: ${authError?.message ?? "unknown error"}` };
  }

  const { data: rows, error: provisionError } = await admin.rpc("provision_tenant", {
    p_legal_name: v.entityName,
    p_branch_full_name: v.branchName,
    p_branch_short_name: shortBranchName(v.branchName),
    p_admin_full_name: v.adminName,
    p_admin_email: v.adminEmail,
    p_admin_username: username,
    p_auth_user_id: created.user.id,
    p_tier: v.tier,
    p_modules: v.modules,
    p_agreed_rate: v.rate,
    p_created_by_email: challenge.email,
  });
  const row = rows?.[0];
  if (provisionError || !row) {
    await admin.auth.admin.deleteUser(created.user.id);
    return { ok: false, error: `Could not create the organisation: ${provisionError?.message ?? "unknown error"}` };
  }

  await admin
    .from("provisioning_challenges")
    .update({ consumed_at: new Date().toISOString(), consumed_entity_id: row.entity_id })
    .eq("id", challenge.id);
  await clearGateCookie();

  const loginUrl = `${APP_URL}/sign-in`;
  const welcome = await sendEmail({
    to: v.adminEmail,
    subject: `Welcome to ShiftDesk — ${v.entityName}`,
    html: emailShell(
      `Welcome to ShiftDesk, ${esc(v.adminName)}`,
      `<p>Your organisation <strong>${esc(v.entityName)}</strong> is set up on ShiftDesk, and you are its super admin.</p>
       <table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;margin:12px 0;">
         <tr><td style="padding:3px 14px 3px 0;color:#8490a4;">Organisation</td><td>${esc(v.entityName)}</td></tr>
         <tr><td style="padding:3px 14px 3px 0;color:#8490a4;">Org ID</td><td style="font-family:monospace;">${row.org_id}</td></tr>
         <tr><td style="padding:3px 14px 3px 0;color:#8490a4;">Login page</td><td><a href="${loginUrl}">${loginUrl}</a></td></tr>
         <tr><td style="padding:3px 14px 3px 0;color:#8490a4;">Username</td><td style="font-family:monospace;">${esc(v.adminEmail)}<br><span style="color:#8490a4;">or ${esc(username)}</span></td></tr>
         <tr><td style="padding:3px 14px 3px 0;color:#8490a4;">Temporary password</td><td style="font-family:monospace;">${esc(temporaryPassword)}</td></tr>
       </table>
       <p>You'll be asked to choose your own password the first time you sign in.</p>`,
    ),
  });

  return {
    ok: true,
    orgId: row.org_id,
    entityName: v.entityName,
    adminEmail: v.adminEmail,
    username,
    temporaryPassword,
    loginUrl,
    welcomeEmailSent: welcome.ok,
  };
}
