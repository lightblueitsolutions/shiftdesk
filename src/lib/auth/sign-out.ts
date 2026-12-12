"use server";

import { redirect } from "next/navigation";

import { clearTwoFactorSessionCookie } from "@/lib/auth/two-factor";
import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  // §5.7: a session-verified second factor must never outlive the sign-in
  // it belonged to — otherwise signing out and back in on the same browser
  // would skip the second factor it is meant to re-ask for. The long-lived
  // "remember this computer" cookie is untouched: it is supposed to survive
  // a sign-out, that is the point of it.
  await clearTwoFactorSessionCookie();
  redirect("/sign-in");
}
