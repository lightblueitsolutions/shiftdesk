"use server";

import { redirect } from "next/navigation";

import { appNameOf, authUserId, needsFreshSecondStep, openConnection, validAuthorizationId } from "@/lib/ai/connect-data";
import { signInStep } from "@/lib/ai/sign-in-step";
import { refusalText } from "@/lib/ai/view";
import { rememberReturnTo } from "@/lib/auth/return-to";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * The AI connect page's decisions (LBIT v6.1 §22.2): finishing sign-in, Allow and Cancel.
 * Allow records the connection through the server-only database function and only then
 * approves the request at Supabase, which hands control back to the AI app.
 */

export interface ConnectState {
  error?: string;
  done?: { url: string; appName: string };
  cancelled?: string;
}

const EXPIRED = "This connection request has expired. Start again from your AI app.";

// Allow and Cancel must not write cookies. A cookie written by a Server Action makes Next.js
// re-render the page in the same response; the page then reads the authorization again,
// which Supabase refuses once it is decided, and the "expired" view replaced the Connected
// screen before it could send the browser back to the AI app (13 Dec 2026). The sign-in
// detour's return cookie is cleared when it is read (afterSignInPath) or after 10 minutes.

/** Not fully signed in yet: finish whichever sign-in step is outstanding, then come back here. */
export async function continueSignInAction(formData: FormData) {
  const aid = formData.get("authorization_id");
  if (!validAuthorizationId(aid)) redirect("/connect-ai/allow");
  await rememberReturnTo(`/connect-ai?authorization_id=${aid}`);
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (user.mustChangePassword) redirect("/change-password");
  redirect("/verify-2fa");
}

export async function allowConnectAction(_: ConnectState, formData: FormData): Promise<ConnectState> {
  const aid = formData.get("authorization_id");
  if (!validAuthorizationId(aid) || (await signInStep()) !== "done") return { error: EXPIRED };
  const uid = await authUserId();
  if (!uid) return { error: EXPIRED };
  if (await needsFreshSecondStep()) return { error: "Confirm it is you first." };

  const supabase = await createClient();
  const { data: details } = await supabase.auth.oauth.getAuthorizationDetails(aid);
  if (!details) return { error: EXPIRED };
  if (!("authorization_id" in details)) return { done: { url: details.redirect_url, appName: "your AI app" } };
  const appName = appNameOf(details.client.name);

  const opened = await openConnection(uid, details.client.id, true);
  if (!opened.ok) return { error: refusalText(opened.reason) ?? EXPIRED };
  const { data: approved, error } = await supabase.auth.oauth.approveAuthorization(aid, { skipBrowserRedirect: true });
  if (error || !approved?.redirect_url) {
    // Supabase did not approve: take the connection back so nothing is left half made.
    if (opened.id) {
      await (supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => Promise<unknown>)("ai_disconnect", { p_id: opened.id, p_scope: null });
    }
    return { error: EXPIRED };
  }
  return { done: { url: approved.redirect_url, appName } };
}

export async function cancelConnectAction(_: ConnectState, formData: FormData): Promise<ConnectState> {
  const aid = formData.get("authorization_id");
  if (!validAuthorizationId(aid)) return { error: EXPIRED };
  const { data } = await (await createClient()).auth.oauth.denyAuthorization(aid, { skipBrowserRedirect: true });
  return { cancelled: data?.redirect_url ?? "" };
}
