import "server-only";

import type { MyAiState } from "@/lib/ai/data";
import { signInStep } from "@/lib/ai/sign-in-step";
import { getCurrentUser, requiresSecondFactor } from "@/lib/auth/session";
import { secondFactorClearedWithin } from "@/lib/auth/two-factor";
import { allowedSecondFactorMethods, readFirstFactor } from "@/lib/auth/two-factor-policy";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Reads for the AI connect page (LBIT v6.1 §22.2). Supabase's OAuth server sends the browser
 * here with an authorization id; the page shows who is signed in, the organisation, the AI
 * app's registered name, and asks for a fresh second step when the user's role needs one.
 */

/** How recent the second step must be to connect an AI app. */
export const FRESH_SECOND_STEP_MINUTES = 10;

export const validAuthorizationId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{8,200}$/.test(v);

export type ConnectView =
  | { kind: "sign_in"; step: "signed-out" | "incomplete" }
  | { kind: "expired" }
  | { kind: "redirect"; url: string }
  | { kind: "refused"; reason: string; appName: string; state: MyAiState | null }
  | { kind: "second_step"; appName: string; state: MyAiState; methods: ("email" | "authenticator")[]; canUseBackupCode: boolean }
  | { kind: "allow"; appName: string; state: MyAiState };

export const appNameOf = (name: string | null | undefined) => (name || "AI assistant").slice(0, 80);

/** Checks (p_commit false) or records (true) a connection, as the server: the user's id comes from their verified session. */
export async function openConnection(authUserId: string, clientId: string, commit: boolean) {
  const admin = createAdminClient();
  const rpc = admin.rpc.bind(admin) as unknown as (f: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc("ai_connection_open", { p_auth_user: authUserId, p_client: clientId, p_commit: commit });
  if (error) return { ok: false, reason: "inactive" } as const;
  return (data ?? { ok: false, reason: "inactive" }) as { ok: boolean; reason?: string; id?: string; ai_app?: string };
}

/** The signed-in auth user's id, from the verified session. */
export async function authUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
}

/** Whether this sign-in still needs a fresh second step before it may connect an AI app. */
export async function needsFreshSecondStep(): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return true;
  return requiresSecondFactor(user) && !(await secondFactorClearedWithin(user.userId, FRESH_SECOND_STEP_MINUTES));
}

/** Everything the connect page needs to decide what to show. */
export async function connectView(authorizationId: string): Promise<ConnectView> {
  const step = await signInStep();
  if (step !== "done") return { kind: "sign_in", step };
  const uid = await authUserId();
  if (!uid) return { kind: "sign_in", step: "signed-out" };

  const supabase = await createClient();
  const { data: details, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error || !details) return { kind: "expired" };
  if (!("authorization_id" in details)) return { kind: "redirect", url: details.redirect_url };
  const appName = appNameOf(details.client.name);

  const { data: st } = await (supabase.rpc as unknown as (f: string) => Promise<{ data: unknown }>)("my_ai_state");
  const state = (st ?? null) as MyAiState | null;
  // Checks the switches and records a refusal (§22.7); nothing is connected yet.
  const check = await openConnection(uid, details.client.id, false);
  if (!check.ok || !state) return { kind: "refused", reason: check.reason ?? "inactive", appName, state };

  if (await needsFreshSecondStep()) {
    const user = (await getCurrentUser())!;
    return {
      kind: "second_step",
      appName,
      state,
      methods: allowedSecondFactorMethods(user, await readFirstFactor()),
      canUseBackupCode: user.isEntityAdmin,
    };
  }
  return { kind: "allow", appName, state };
}
