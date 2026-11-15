import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell/app-shell";
import { can, getCurrentUser } from "@/lib/auth/session";
import { NAV_MODULES, SETTINGS_MODULE } from "@/lib/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  // Blueprint §6: an administrator-issued password must be replaced before
  // anything else. Enforced here, in the layout, so no module page can be
  // reached around it.
  if (user.mustChangePassword) redirect("/change-password");

  // RLS already limits this to the branches the user may see, so the count is
  // theirs rather than the entity's.
  const supabase = await createClient();
  const { data: branches } = await supabase
    .from("branches")
    .select("id, short_name")
    .eq("is_active", true)
    .order("short_name");

  const visible = branches ?? [];
  const branchLabel =
    visible.length === 1 ? visible[0].short_name : `${visible.length} branches`;

  return (
    <AppShell
      modules={NAV_MODULES.filter((item) => can(user, item.permission))}
      settings={can(user, SETTINGS_MODULE.permission) ? SETTINGS_MODULE : null}
      fullName={user.fullName}
      username={user.username}
      entityName={user.entity.name}
      orgId={user.entity.orgId}
      branchLabel={branchLabel}
    >
      {children}
    </AppShell>
  );
}
