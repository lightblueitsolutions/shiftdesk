import "server-only";

import { toIndianPhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";

export type ResolvedAccount = { userId: string; email: string };

/**
 * Finds the account an identity (username, email or mobile number) points
 * to, exactly as sign-in-flow-standard.md §2 describes it:
 *
 *   - An exact username or email always wins, so a username made only of
 *     digits still works.
 *   - Otherwise the value is treated as a mobile number. If it matches no
 *     account, or matches more than one, the lookup fails like any unknown
 *     name.
 *
 * Runs on the service role, before any session exists, exactly like
 * `resolve_login_email` already does for the password form — never exposed
 * to the browser, and the caller must not let its result (or its absence)
 * change the response in a way that confirms whether an account exists.
 */
export async function resolveSignInAccount(rawIdentity: string): Promise<ResolvedAccount | null> {
  const identity = rawIdentity.trim();
  if (!identity) return null;

  const admin = createAdminClient();
  const escaped = identity.replace(/[\\%_]/g, "\\$&");

  if (identity.includes("@")) {
    const { data } = await admin
      .from("users")
      .select("id, email")
      .ilike("email", escaped)
      .eq("is_active", true)
      .not("auth_user_id", "is", null)
      .limit(2);
    return data?.length === 1 ? { userId: data[0].id, email: data[0].email } : null;
  }

  // Username: resolved through the same service-role-only RPC the password
  // form uses, so a username is never walked by trial queries.
  const { data: usernameEmail } = await admin.rpc("resolve_login_email", { lookup_username: identity });
  if (usernameEmail) {
    const { data: row } = await admin
      .from("users")
      .select("id")
      .eq("email", usernameEmail)
      .eq("is_active", true)
      .maybeSingle();
    if (row) return { userId: row.id, email: usernameEmail };
  }

  // Otherwise, a mobile number.
  const phone = toIndianPhone(identity);
  if (!phone || phone === "invalid") return null;

  const { data: byPhone } = await admin
    .from("users")
    .select("id, email")
    .eq("phone", phone)
    .eq("is_active", true)
    .not("auth_user_id", "is", null)
    .limit(2);
  return byPhone?.length === 1 ? { userId: byPhone[0].id, email: byPhone[0].email } : null;
}

/** "a•••@example.com" — enough to recognise the address, never enough to read it back. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "•••";
  const head = local.slice(0, 1) || "•";
  return `${head}${"•".repeat(Math.max(3, local.length - 1))}@${domain}`;
}
