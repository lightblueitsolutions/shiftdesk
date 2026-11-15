import "server-only";

import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  userId: string;
  username: string;
  fullName: string;
  isEntityAdmin: boolean;
  mustChangePassword: boolean;
  /** Permission codes the user's role holds. Empty for an entity admin, who bypasses them. */
  permissions: ReadonlySet<string>;
  entity: {
    id: string;
    name: string;
    orgId: number;
    /** IANA zone, e.g. "Asia/Kolkata". Every calendar date is read in it. */
    timezone: string;
  };
};

/**
 * The signed-in user's ShiftDesk profile, or null.
 *
 * Every field here comes back through Row Level Security, so this returns
 * what the caller is actually allowed to see rather than what an admin would.
 * A session whose auth user has no `public.users` row — an orphan, or an
 * account whose row was deactivated — is treated as signed out.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  // The Supabase client reads the clock to decide whether the access token has
  // expired, and under Cache Components an unguarded `Date.now()` fails the
  // render. This marks every caller as request-time work, which it is: the
  // answer depends on a cookie and can never be prerendered.
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("users")
    .select(
      "id, username, full_name, is_entity_admin, must_change_password, entity_id, role_id, entities(legal_name, trade_name, org_id, timezone)",
    )
    .eq("auth_user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!data || !data.entities) return null;

  // An entity admin bypasses per-permission checks, so there is nothing to
  // fetch for them.
  let permissions: ReadonlySet<string> = new Set();
  if (!data.is_entity_admin && data.role_id) {
    const { data: granted } = await supabase
      .from("role_permissions")
      .select("permission_code")
      .eq("entity_id", data.entity_id)
      .eq("role_id", data.role_id);
    permissions = new Set((granted ?? []).map((row) => row.permission_code));
  }

  return {
    userId: data.id,
    username: data.username,
    fullName: data.full_name,
    isEntityAdmin: data.is_entity_admin,
    mustChangePassword: data.must_change_password,
    permissions,
    entity: {
      id: data.entity_id,
      name: data.entities.trade_name ?? data.entities.legal_name,
      orgId: data.entities.org_id,
      timezone: data.entities.timezone || "Asia/Kolkata",
    },
  };
}

/** Whether the user may see something gated by `code`. */
export function can(user: CurrentUser, code: string): boolean {
  return user.isEntityAdmin || user.permissions.has(code);
}
