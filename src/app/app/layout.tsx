import { redirect } from "next/navigation";

import { AppShell } from "@/components/app-shell/app-shell";
import { SubscriptionBanner } from "@/components/app-shell/subscription-banner";
import { canSelf, canUseMcp, getCurrentUser, requiresSecondFactor } from "@/lib/auth/session";
import { secondFactorAlreadyCleared } from "@/lib/auth/two-factor";
import { getSelectedBranchId } from "@/lib/branches/selection";
import { ADMIN_MENU, NAV_MENU, visibleMenu, type NavMenu } from "@/lib/navigation";
import { recentNotifications } from "@/lib/notifications/data";
import { createClient } from "@/lib/supabase/server";

/**
 * Opts this segment out of Next's instant-navigation validation, so moving
 * into /app blocks on the server instead of being flagged for not having a
 * static shell. It does not make the route dynamic: that comes from
 * `connection()` in the Supabase client and `getCurrentUser`, which must run
 * before anything reads the clock.
 */
export const instant = false;

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The branch list needs only the session cookie, not the profile, so it is
  // fetched alongside the user rather than after it. RLS returns nothing to a
  // signed-out caller, who is redirected below anyway.
  const [user, { data: branches }, notifications] = await Promise.all([
    getCurrentUser(),
    createClient().then((supabase) =>
      supabase.from("branches").select("id, short_name, branch_code").eq("is_active", true).order("short_name"),
    ),
    // Reuses the dashboard tile's own data source (audit §9.2): same
    // RLS-scoped query, just surfaced in the top bar on every page too.
    recentNotifications(),
  ]);
  if (!user) redirect("/sign-in");
  // Blueprint §6: an administrator-issued password must be replaced before
  // anything else. Enforced here, in the layout, so no module page can be
  // reached around it.
  if (user.mustChangePassword) redirect("/change-password");

  // §5.7: a second factor that is not yet cleared for this sign-in blocks
  // every module page the same way an unset password does, above — checked
  // here so no route under /app can be reached around it, including one
  // typed directly into the address bar. requiresSecondFactor is false for
  // every user today (two_factor_on defaults to false, every role's
  // two_factor_mode defaults to 'off'), so this is a no-op for the existing
  // population.
  if (requiresSecondFactor(user) && !(await secondFactorAlreadyCleared(user.userId))) {
    redirect("/verify-2fa");
  }

  // RLS already limits the branch list to the ones the user may see, so the
  // count is theirs rather than the entity's.
  const visible = branches ?? [];
  const branchOptions = visible.map((b) => ({ id: b.id, shortName: b.short_name, branchCode: b.branch_code }));
  const selectedBranchId = await getSelectedBranchId(visible.map((b) => b.id));
  // Entity admins and branches.manage already see every branch via RLS
  // (branches_select), so "branches" above is truthfully the whole entity
  // for them. Anyone else only ever gets their assigned subset, and the
  // selector must say so rather than imply entity-wide reach (Dec 2026 fix).
  const canViewAllBranches = user.isEntityAdmin || user.permissions.has("branches.manage");

  const allowed = (permission: string) => canSelf(user, permission);

  return (
    <AppShell
      menu={NAV_MENU.map((m) => visibleMenu(m, allowed)).filter((m): m is NavMenu => m !== null)}
      admin={visibleMenu(ADMIN_MENU, allowed)}
      fullName={user.fullName}
      employeeId={user.employeeId}
      username={user.username}
      entityName={user.entity.name}
      branches={branchOptions}
      selectedBranchId={selectedBranchId}
      canViewAllBranches={canViewAllBranches}
      notifications={notifications}
      timeZone={user.entity.timezone}
      showMcp={canUseMcp(user)}
    >
      <SubscriptionBanner status={user.entity.subscriptionStatus} graceUntil={user.entity.graceUntil} />
      {children}
    </AppShell>
  );
}
