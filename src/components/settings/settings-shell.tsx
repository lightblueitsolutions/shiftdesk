import Link from "next/link";
import {
  Bell,
  Building,
  Building2,
  CalendarClock,
  CreditCard,
  Gift,
  IndianRupee,
  Landmark,
  MessageSquareText,
  Repeat,
  ScrollText,
  ShieldCheck,
  Timer,
  UserCog,
  UsersRound,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import type { CurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const SETTINGS_TABS = [
  { value: "organisation", label: "Organisation Profile" },
  { value: "subscription", label: "Subscription" },
  { value: "wage", label: "Wage & Tax" },
  { value: "requests", label: "Shift Swap & Offer" },
  { value: "approvals", label: "Approval Rules" },
  { value: "attendance", label: "Attendance Rules" },
  { value: "notifications", label: "Notifications" },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]["value"];

type Item = {
  key: string;
  label: string;
  icon: LucideIcon;
  /** A Settings tab, rendered at /app/settings?tab=… */
  tab?: SettingsTab;
  /** Or a standalone page (the master lists). */
  href?: string;
  permission: string | string[];
};

type Group = { label: string; icon: LucideIcon; items: Item[] };

const ORG_SETTINGS = "settings.organisation.manage";

/**
 * Zoho-Shifts-style grouping: each group is a heading with its own icon,
 * and the items under it sit indented on a rail, so a header never reads as
 * a clickable item.
 */
export const SETTINGS_GROUPS: Group[] = [
  {
    label: "Organisation",
    icon: Landmark,
    items: [
      { key: "organisation", label: "Organisation Profile", icon: Building, tab: "organisation", permission: ORG_SETTINGS },
      { key: "subscription", label: "Subscription", icon: CreditCard, tab: "subscription", permission: ORG_SETTINGS },
      { key: "branches", label: "Branch Master", icon: Building2, href: "/app/branches", permission: "branches.view" },
    ],
  },
  {
    label: "People & Access",
    icon: UserCog,
    items: [
      { key: "users", label: "People", icon: UsersRound, href: "/app/users", permission: ["users.view", "doctors.view"] },
      { key: "roles", label: "Role Master", icon: ShieldCheck, href: "/app/users/roles", permission: ["roles.view", "roles.manage"] },
    ],
  },
  {
    label: "Scheduling",
    icon: CalendarClock,
    items: [
      { key: "requests", label: "Shift Swap & Offer", icon: Repeat, tab: "requests", permission: ORG_SETTINGS },
      { key: "approvals", label: "Approval Rules", icon: Workflow, tab: "approvals", permission: ORG_SETTINGS },
      { key: "attendance", label: "Attendance Rules", icon: Timer, tab: "attendance", permission: ORG_SETTINGS },
    ],
  },
  {
    label: "Notifications",
    icon: Bell,
    items: [
      { key: "notifications", label: "Notifications", icon: Bell, tab: "notifications", permission: ORG_SETTINGS },
      { key: "templates", label: "Message Templates", icon: MessageSquareText, href: "/app/settings/templates", permission: ["templates.view", "templates.manage"] },
    ],
  },
  {
    label: "Pay",
    icon: IndianRupee,
    items: [
      { key: "wage", label: "Wage & Tax", icon: IndianRupee, tab: "wage", permission: ORG_SETTINGS },
      { key: "incentives", label: "Incentive Types", icon: Gift, href: "/app/settings/incentives", permission: "settings.wage.manage" },
    ],
  },
  {
    label: "Compliance",
    icon: ScrollText,
    items: [{ key: "activity", label: "Audit Trail", icon: ScrollText, href: "/app/activity", permission: "activity_log.view" }],
  },
];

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
  const groups = SETTINGS_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => [i.permission].flat().some((p) => can(user, p))) })).filter(
    (g) => g.items.length,
  );

  const isActive = (i: Item) => (i.tab ? activeTab === i.tab : activeHref === i.href);
  const hrefOf = (i: Item) => (i.tab ? `/app/settings?tab=${i.tab}` : i.href!);

  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      {/* Phone: one scrollable row of items, no group headers. */}
      <nav aria-label="Settings sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 sm:hidden">
        {groups.flatMap((g) =>
          g.items.map((i) => (
            <Link
              key={i.key}
              href={hrefOf(i)}
              aria-current={isActive(i) ? "page" : undefined}
              className={cn(
                "whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive(i) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {i.label}
            </Link>
          )),
        )}
      </nav>

      {/* Tablet and up: grouped sidebar. */}
      <nav
        aria-label="Settings sections"
        className="hidden w-60 shrink-0 flex-col gap-5 self-start rounded-xl border bg-card p-3 sm:flex"
      >
        {groups.map((g) => (
          <div key={g.label} className="flex flex-col gap-1.5">
            <h2 className="flex items-center gap-2 px-1 font-heading text-sm font-semibold text-foreground">
              <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                <g.icon className="size-3.5" />
              </span>
              {g.label}
            </h2>
            <ul className="ml-4 flex flex-col gap-0.5 border-l pl-2">
              {g.items.map((i) => (
                <li key={i.key}>
                  <Link
                    href={hrefOf(i)}
                    aria-current={isActive(i) ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm transition-colors",
                      isActive(i)
                        ? "bg-primary/10 font-medium text-primary before:absolute before:-left-[9px] before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <i.icon className="size-4 shrink-0" />
                    {i.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col gap-6">{children}</div>
    </div>
  );
}
