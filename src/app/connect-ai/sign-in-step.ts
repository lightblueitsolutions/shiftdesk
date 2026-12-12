import "server-only";

import { getCurrentUser, requiresSecondFactor } from "@/lib/auth/session";
import { secondFactorAlreadyCleared } from "@/lib/auth/two-factor";

/**
 * The same gates AppLayout puts in front of every module page: an AI app may
 * only be connected by a sign-in that could open the app itself.
 */
export async function signInStep(): Promise<"signed-out" | "incomplete" | "done"> {
  const user = await getCurrentUser();
  if (!user) return "signed-out";
  if (user.mustChangePassword) return "incomplete";
  if (requiresSecondFactor(user) && !(await secondFactorAlreadyCleared(user.userId))) return "incomplete";
  return "done";
}
