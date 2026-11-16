import Link from "next/link";
import { Building2, ScrollText, ShieldCheck, Stethoscope, UsersRound } from "lucide-react";

import type { CurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const SETTINGS_TABS = [
  { value: "organisation", label: "Organisation" },
  { value: "wage", label: "Wage & Tax" },
  { value: "requests", label: "Shift Swap & Offer" },
  { value: "approvals", label: "Approvals" },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]["value"];

export const SETTINGS_MASTERS = [
  { href: "/app/branches", label: "Branch Master", icon: Building2, permission: "branches.view" },
  { href: "/app/users", label: "User Master", icon: UsersRound, permission: "users.view" },
  { href: "/app/users/roles", label: "Role Master", icon: ShieldCheck, permission: "roles.manage" },
  { href: "/app/doctors", label: "Doctor Master", icon: Stethoscope, permission: "doctors.view" },
  { href: "/app/activity", label: "Audit Trail", icon: ScrollText, permission: "activity_log.view" },
] as const;

/**
 * The Settings left sidebar, shared by the Settings tabs and every Master
 * List page it links to, so the sidebar stays on screen across the whole
 * section instead of disappearing behind a plain full-page navigation.
 */
export function SettingsShell({
  user,
  activeTab,
  activeHref,
  children,
}: {
  user: CurrentUser;
  activeTab?: SettingsTab;
  activeHref?: string;
  children: React.ReactNode;
}) {
  const masters = SETTINGS_MASTERS.filter((m) => can(user, m.permission));

  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto sm:w-56 sm:shrink-0 sm:flex-col sm:overflow-visible">
        <p className="hidden px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:block">
          Entity Settings
        </p>
        {SETTINGS_TABS.map((t) => (
          <Link
            key={t.value}
            href={`/app/settings?tab=${t.value}`}
            aria-current={activeTab === t.value ? "page" : undefined}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors sm:whitespace-normal",
              activeTab === t.value ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}

        {masters.length ? (
          <>
            <p className="hidden px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:block">
              Master Lists
            </p>
            {masters.map((m) => (
              <Link
                key={m.href}
                href={m.href}
                aria-current={activeHref === m.href ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors sm:whitespace-normal",
                  activeHref === m.href ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <m.icon className="size-4 shrink-0" />
                {m.label}
              </Link>
            ))}
          </>
        ) : null}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col gap-6">{children}</div>
    </div>
  );
}
