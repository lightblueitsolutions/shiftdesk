import "server-only";

import { cookies } from "next/headers";

import { requiresSecondFactor, type CurrentUser } from "@/lib/auth/session";
import { secondFactorAlreadyCleared } from "@/lib/auth/two-factor";

/**
 * Pure(ish) second-factor policy helpers — kept out of two-factor-verify.ts
 * because that file is `"use server"`, where every export must be a Server
 * Action (an async function); a plain synchronous helper like
 * `allowedSecondFactorMethods` cannot live there.
 */

const FIRST_FACTOR_COOKIE = "sd_2fa_first_factor";

export type FirstFactor = "password" | "otp";

/**
 * Which first factor got the user to this gate (sign-in.ts / otp.ts set
 * this right before redirecting to /verify-2fa). Short-lived and read once:
 * §5.7 requires the second factor be the authenticator app only when the
 * first factor was already an email code — never email, then email again.
 */
export async function setFirstFactorCookie(value: FirstFactor): Promise<void> {
  const jar = await cookies();
  jar.set(FIRST_FACTOR_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 10 * 60,
  });
}

export async function readFirstFactor(): Promise<FirstFactor> {
  const jar = await cookies();
  const value = jar.get(FIRST_FACTOR_COOKIE)?.value;
  return value === "otp" ? "otp" : "password";
}

/** The second-factor methods actually offered right now, given the role's allowed methods and which first factor was used. */
export function allowedSecondFactorMethods(user: CurrentUser, firstFactor: FirstFactor): ("email" | "authenticator")[] {
  const roleMethods = new Set(user.twoFactor.methods);
  const methods: ("email" | "authenticator")[] = [];
  // Never email-then-email: an email first factor can only be followed by
  // the authenticator app.
  if (firstFactor === "password" && roleMethods.has("email")) methods.push("email");
  if (roleMethods.has("authenticator")) methods.push("authenticator");
  return methods;
}

export type GateStatus =
  | { pending: false }
  | {
      pending: true;
      needsSetup: boolean;
      methods: ("email" | "authenticator")[];
      canUseBackupCode: boolean;
      canRemember: boolean;
    };

/** What /verify-2fa should show for the signed-in user, right now. */
export async function twoFactorGateStatus(user: CurrentUser): Promise<GateStatus> {
  if (!requiresSecondFactor(user)) return { pending: false };
  if (await secondFactorAlreadyCleared(user.userId)) return { pending: false };

  const firstFactor = await readFirstFactor();
  const methods = allowedSecondFactorMethods(user, firstFactor);
  return {
    pending: true,
    needsSetup: !user.twoFactor.totpConfirmed && methods.includes("authenticator"),
    methods,
    canUseBackupCode: user.isEntityAdmin,
    canRemember: user.twoFactor.rememberDays > 0,
  };
}
