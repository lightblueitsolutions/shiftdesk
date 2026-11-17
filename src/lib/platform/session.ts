import "server-only";

import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

export type CurrentPlatformAdmin = {
  id: string;
  fullName: string;
  email: string;
};

/**
 * The signed-in Light Blue platform admin, or null.
 *
 * Separate from `getCurrentUser` (lib/auth/session.ts) on purpose: a
 * platform admin has no `public.users` row — they sit above every Entity
 * (spec §15), not inside one — so the two identities can never collide on
 * the same auth session.
 */
export const getCurrentPlatformAdmin = cache(async (): Promise<CurrentPlatformAdmin | null> => {
  await connection();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const authUserId = auth?.claims.sub;
  if (!authUserId) return null;

  const { data } = await supabase
    .from("platform_admins")
    .select("id, full_name, email")
    .eq("auth_user_id", authUserId)
    .eq("is_active", true)
    .maybeSingle();
  if (!data) return null;

  return { id: data.id, fullName: data.full_name, email: data.email };
});

export async function requirePlatformAdmin(): Promise<CurrentPlatformAdmin> {
  const admin = await getCurrentPlatformAdmin();
  if (!admin) redirect("/platform/sign-in");
  return admin;
}

export async function signOutPlatform() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/platform/sign-in");
}
