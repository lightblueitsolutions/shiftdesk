"use server";

import "server-only";

import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { maskEmail, resolveSignInAccount } from "@/lib/auth/account-lookup";
import { getCurrentUser, requiresSecondFactor } from "@/lib/auth/session";
import { secondFactorAlreadyCleared } from "@/lib/auth/two-factor";
import { setFirstFactorCookie } from "@/lib/auth/two-factor-policy";
import { sendEmail } from "@/lib/email/resend";
import { emailShell } from "@/lib/email/template";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { afterSignInPath } from "@/lib/auth/return-to";

/**
 * Email OTP sign-in (sign-in-flow-standard.md §3-5).
 *
 * The code itself is ours — generated here, hashed, mailed through Resend
 * with ShiftDesk's own template — never Supabase's own OTP email. Once the
 * typed code checks out, `admin.auth.admin.generateLink` mints a one-time
 * Supabase Auth token for the resolved user, and `verifyOtp` on the
 * cookie-aware client exchanges it for a real session, the same way a
 * password sign-in does. Supabase never sends mail in this flow — only
 * Resend does.
 */

const COOKIE = "sd_otp";
const OTP_TTL_MINUTES = 10;
/** Guesses per challenge, across every resend of it (BUG-03: resends no longer reset the count). */
const MAX_OTP_ATTEMPTS = 3;
/** Wrong codes per account per hour, across challenges, before OTP sign-in pauses. */
const MAX_OTP_FAILURES_PER_ACCOUNT_HOUR = 10;
const MAX_SENDS_PER_CHALLENGE = 3;
const RESEND_COOLDOWN_SECONDS = 30;
/** Server-side cap, independent of what one browser session has done (§5). */
const MAX_SENDS_PER_ACCOUNT_5MIN = 3;
/** Generous abuse guard; the spec gives the per-account number, not this one. */
const MAX_SENDS_PER_IP_15MIN = 20;

const sha256 = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const sixDigitCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const newSessionToken = () => randomBytes(32).toString("base64url");
const identityKey = (identity: string) => sha256(identity.trim().toLowerCase());

async function requestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return {
    ip: forwarded || h.get("x-real-ip") || null,
    userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
  };
}

async function setChallengeCookie(token: string) {
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: OTP_TTL_MINUTES * 60,
  });
}

async function clearChallengeCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

type ChallengeRow = {
  id: string;
  target_user_id: string | null;
  identity_hash: string;
  code_hash: string;
  send_count: number;
  attempts: number;
  last_sent_at: string;
  expires_at: string;
  consumed_at: string | null;
  burned_at: string | null;
};

async function currentChallenge(admin: ReturnType<typeof createAdminClient>): Promise<ChallengeRow | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;

  const { data } = await admin
    .from("sign_in_otp_challenges")
    .select("id, target_user_id, identity_hash, code_hash, send_count, attempts, last_sent_at, expires_at, consumed_at, burned_at")
    .eq("session_hash", sha256(token))
    .maybeSingle();
  if (!data || data.burned_at || data.consumed_at) return null;
  if (new Date(data.expires_at).getTime() < Date.now()) return null;
  return data;
}

export type OtpState =
  | null
  | {
      ok: true;
      stage: "code";
      maskedEmail: string | null;
      sendCount: number;
      lastSentAt: number;
    }
  | {
      ok: false;
      stage: "identify" | "code";
      error: string;
      maskedEmail?: string | null;
      sendCount?: number;
      lastSentAt?: number;
    };

/** One row, naming only the event and the account id — never the code, email or mobile number. */
async function auditSignInEvent(admin: ReturnType<typeof createAdminClient>, event: "otp_sent" | "otp_verified" | "otp_failed", userId: string | null) {
  await admin.from("sign_in_audit_events").insert({ user_id: userId, event });
}

async function issueChallenge(identity: string): Promise<OtpState> {
  const admin = createAdminClient();
  const meta = await requestMeta();
  const key = identityKey(identity);
  const since5 = new Date(Date.now() - 5 * 60_000).toISOString();
  const since15 = new Date(Date.now() - 15 * 60_000).toISOString();

  if (meta.ip) {
    const { count: ipCount } = await admin
      .from("sign_in_otp_challenges")
      .select("id", { count: "exact", head: true })
      .eq("ip", meta.ip)
      .gte("created_at", since15);
    if ((ipCount ?? 0) >= MAX_SENDS_PER_IP_15MIN) {
      return { ok: false, stage: "identify", error: "Too many codes asked for. Wait 5 minutes and try again." };
    }
  }

  const account = await resolveSignInAccount(identity);

  if (account) {
    const { count: accountCount } = await admin
      .from("sign_in_otp_challenges")
      .select("id", { count: "exact", head: true })
      .eq("target_user_id", account.userId)
      .gte("created_at", since5);
    if ((accountCount ?? 0) >= MAX_SENDS_PER_ACCOUNT_5MIN) {
      return { ok: false, stage: "identify", error: "Too many codes asked for. Wait 5 minutes and try again." };
    }
  }

  const code = sixDigitCode();
  const token = newSessionToken();

  const { error: insertError } = await admin.from("sign_in_otp_challenges").insert({
    target_user_id: account?.userId ?? null,
    identity_hash: key,
    code_hash: sha256(code),
    session_hash: sha256(token),
    ip: meta.ip,
    user_agent: meta.userAgent,
    expires_at: new Date(Date.now() + OTP_TTL_MINUTES * 60_000).toISOString(),
  });
  if (insertError) {
    return { ok: false, stage: "identify", error: "Sign-in is unavailable. Please try again." };
  }

  if (account) {
    await sendEmail({
      to: account.email,
      subject: `Your ShiftDesk sign-in code: ${code}`,
      html: emailShell(
        "Your one-time password",
        `<p>Your code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#1a1d23;">${code}</p>
         <p>It works for ${OTP_TTL_MINUTES} minutes. If you didn't ask for this, you can ignore it — your password hasn't changed.</p>`,
      ),
    });
    await auditSignInEvent(admin, "otp_sent", account.userId);
  }

  await setChallengeCookie(token);
  return { ok: true, stage: "code", maskedEmail: account ? maskEmail(account.email) : null, sendCount: 1, lastSentAt: Date.now() };
}

export async function requestOtpAction(_previous: OtpState, formData: FormData): Promise<OtpState> {
  const identity = String(formData.get("identity") ?? "").trim();
  if (!identity) {
    return { ok: false, stage: "identify", error: "Enter your username, email or mobile number." };
  }
  return issueChallenge(identity);
}

export async function resendOtpAction(previous: OtpState): Promise<OtpState> {
  const admin = createAdminClient();
  const challenge = await currentChallenge(admin);
  const carried = previous && !previous.ok ? { maskedEmail: previous.maskedEmail, sendCount: previous.sendCount } : previous?.ok ? previous : null;

  if (!challenge) {
    return { ok: false, stage: "identify", error: "That code has expired or was tried too many times. Ask for a new code." };
  }
  if (challenge.send_count >= MAX_SENDS_PER_CHALLENGE) {
    return {
      ok: false,
      stage: "code",
      error: "That was the last resend. Start again.",
      maskedEmail: carried?.maskedEmail ?? null,
      sendCount: challenge.send_count,
    };
  }
  const secondsSinceLastSend = (Date.now() - new Date(challenge.last_sent_at).getTime()) / 1000;
  if (secondsSinceLastSend < RESEND_COOLDOWN_SECONDS) {
    return {
      ok: true,
      stage: "code",
      maskedEmail: carried?.maskedEmail ?? null,
      sendCount: challenge.send_count,
      lastSentAt: new Date(challenge.last_sent_at).getTime(),
    };
  }

  const meta = await requestMeta();
  if (challenge.target_user_id) {
    const since5 = new Date(Date.now() - 5 * 60_000).toISOString();
    const { count: accountCount } = await admin
      .from("sign_in_otp_challenges")
      .select("id", { count: "exact", head: true })
      .eq("target_user_id", challenge.target_user_id)
      .gte("created_at", since5);
    if ((accountCount ?? 0) >= MAX_SENDS_PER_ACCOUNT_5MIN) {
      return { ok: false, stage: "identify", error: "Too many codes asked for. Wait 5 minutes and try again." };
    }
  }

  const code = sixDigitCode();
  const nextSendCount = challenge.send_count + 1;
  await admin
    .from("sign_in_otp_challenges")
    // attempts is deliberately NOT reset (BUG-03): a resend used to hand an
    // attacker three fresh guesses. The cap is per challenge, across sends.
    .update({ code_hash: sha256(code), send_count: nextSendCount, last_sent_at: new Date().toISOString(), ip: meta.ip })
    .eq("id", challenge.id);

  if (challenge.target_user_id) {
    const { data: user } = await admin.from("users").select("email").eq("id", challenge.target_user_id).maybeSingle();
    if (user) {
      await sendEmail({
        to: user.email,
        subject: `Your ShiftDesk sign-in code: ${code}`,
        html: emailShell(
          "Your one-time password",
          `<p>Your code is</p><p style="font-size:28px;font-weight:700;letter-spacing:6px;color:#1a1d23;">${code}</p>
           <p>It works for ${OTP_TTL_MINUTES} minutes. If you didn't ask for this, you can ignore it — your password hasn't changed.</p>`,
        ),
      });
      await auditSignInEvent(admin, "otp_sent", challenge.target_user_id);
    }
  }

  return { ok: true, stage: "code", maskedEmail: carried?.maskedEmail ?? null, sendCount: nextSendCount, lastSentAt: Date.now() };
}

export async function startOverOtpAction(): Promise<void> {
  await clearChallengeCookie();
}

export async function verifyOtpAction(previous: OtpState, formData: FormData): Promise<OtpState> {
  const admin = createAdminClient();
  const challenge = await currentChallenge(admin);
  const carried = previous && !previous.ok ? { maskedEmail: previous.maskedEmail, sendCount: previous.sendCount } : previous?.ok ? previous : null;

  if (!challenge) {
    return { ok: false, stage: "identify", error: "That code has expired or was tried too many times. Ask for a new code." };
  }

  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  const expired: OtpState = {
    ok: false,
    stage: "identify",
    error: "That code has expired or was tried too many times. Ask for a new code.",
  };

  // Per-account ceiling across challenges, so starting over again and again
  // can't buy unlimited guesses either.
  if (challenge.target_user_id) {
    const { count: recentFailures } = await admin
      .from("sign_in_audit_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", challenge.target_user_id)
      .eq("event", "otp_failed")
      .gte("created_at", new Date(Date.now() - 60 * 60_000).toISOString());
    if ((recentFailures ?? 0) >= MAX_OTP_FAILURES_PER_ACCOUNT_HOUR) {
      await admin.from("sign_in_otp_challenges").update({ burned_at: new Date().toISOString() }).eq("id", challenge.id);
      await clearChallengeCookie();
      // Same wording as any spent challenge, so the ceiling doesn't reveal
      // which identities are real accounts.
      return expired;
    }
  }

  // Spend the guess atomically BEFORE comparing (BUG-03). The read above is
  // only a fast path: parallel requests all saw the same attempt count, and
  // each got a free guess. consume_otp_attempt is one UPDATE ... RETURNING,
  // so no more than MAX_OTP_ATTEMPTS comparisons can ever happen per
  // challenge, however many requests arrive at once.
  const { data: spent } = await admin.rpc("consume_otp_attempt", {
    p_challenge_id: challenge.id,
    p_max: MAX_OTP_ATTEMPTS,
  });
  const guess = spent?.[0];
  if (!guess) {
    await clearChallengeCookie();
    return expired;
  }

  if (code.length !== 6 || sha256(code) !== guess.code_hash) {
    if (challenge.target_user_id) await auditSignInEvent(admin, "otp_failed", challenge.target_user_id);
    if (guess.attempts >= MAX_OTP_ATTEMPTS) {
      await clearChallengeCookie();
      return expired;
    }
    return {
      ok: false,
      stage: "code",
      error: "That code is not right. Check the email and try again.",
      maskedEmail: carried?.maskedEmail ?? null,
      sendCount: challenge.send_count,
    };
  }

  if (!challenge.target_user_id) {
    // The code matched because no real code was ever sent for an unknown
    // identity — see issueChallenge. Same message as a wrong code, so an
    // unknown identity and a mistyped code are indistinguishable.
    return {
      ok: false,
      stage: "code",
      error: "That code is not right. Check the email and try again.",
      maskedEmail: null,
      sendCount: challenge.send_count,
    };
  }

  // Only one request may turn a right code into a session, even if two
  // arrive together with it.
  const { data: claimed } = await admin.rpc("claim_otp_challenge", { p_challenge_id: challenge.id });
  if (!claimed) {
    await clearChallengeCookie();
    return expired;
  }

  const { data: user } = await admin.from("users").select("email").eq("id", challenge.target_user_id).maybeSingle();
  if (!user) {
    return { ok: false, stage: "identify", error: "That code has expired or was tried too many times. Ask for a new code." };
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  if (linkError || !link) {
    return { ok: false, stage: "identify", error: "Sign-in is unavailable. Please try again." };
  }

  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({
    type: "magiclink",
    token_hash: link.properties.hashed_token,
    email: user.email,
  });
  if (verifyError) {
    return { ok: false, stage: "identify", error: "Sign-in is unavailable. Please try again." };
  }

  await auditSignInEvent(admin, "otp_verified", challenge.target_user_id);
  await clearChallengeCookie();

  // §5.7: same gate as the password path (sign-in.ts), with one extra rule —
  // an email code already got them here, so the second factor (when one is
  // required) can only ever be the authenticator app, never another email
  // code. secondFactorRequirement / allowedSecondFactorMethods (two-factor-
  // verify.ts) enforce that by excluding "email" whenever firstFactor is
  // "otp". For every user today this whole branch is unreachable the same
  // way the password path's is: two_factor_on defaults to false and every
  // role's two_factor_mode defaults to 'off'.
  const signedInUser = await getCurrentUser();
  if (signedInUser && requiresSecondFactor(signedInUser) && !(await secondFactorAlreadyCleared(signedInUser.userId))) {
    await setFirstFactorCookie("otp");
    redirect("/verify-2fa");
  }

  redirect(await afterSignInPath());
}
