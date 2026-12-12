"use server";

import { redirect } from "next/navigation";

import { rememberReturnTo } from "@/lib/auth/return-to";
import { getCurrentUser } from "@/lib/auth/session";
import { signInStep } from "./sign-in-step";
import { createClient } from "@/lib/supabase/server";

function authorizationId(formData: FormData): string {
  const id = String(formData.get("authorization_id") ?? "");
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error("Invalid authorization request.");
  return id;
}

/**
 * Not fully signed in yet: finish whichever sign-in step is outstanding, then
 * come back to this exact request.
 */
export async function continueSignIn(formData: FormData) {
  await rememberReturnTo(`/oauth/consent?authorization_id=${authorizationId(formData)}`);
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (user.mustChangePassword) redirect("/change-password");
  redirect("/verify-2fa");
}

export async function decideConnection(formData: FormData) {
  const id = authorizationId(formData);
  if ((await signInStep()) !== "done") throw new Error("Finish signing in first.");

  const supabase = await createClient();
  const { data, error } =
    formData.get("decision") === "approve"
      ? await supabase.auth.oauth.approveAuthorization(id)
      : await supabase.auth.oauth.denyAuthorization(id);
  if (error || !data) throw new Error(error?.message ?? "Could not complete the connection.");

  redirect(data.redirect_url);
}
