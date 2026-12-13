import Link from "next/link";
import {
  Bell,
  Bot,
  Building,
  Building2,
  CalendarClock,
  CreditCard,
  Gift,
  IndianRupee,
  Languages,
  MessageSquareText,
  Repeat,
  ScrollText,
  ShieldCheck,
  Timer,
  UsersRound,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import type { CurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/session";
import { SUPER_ADMIN_ONLY } from "@/lib/navigation";
import { cn } from "@/lib/utils";

import { SettingsSearch } from "./settings-search";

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
  /** Reserved nav slot with no page behind it yet (LBIT v6.1 §8.6 Terminology). */
  disabled?: boolean;
  disabledHint?: string;
};

/** A sub-heading inside a section, e.g. a module name under Rule Settings. */
type Group = { label?: string; icon?: LucideIcon; items: Item[] };

/** One of the three fixed top-level headings required by LBIT v6.1 §8. */
type Section = { label: "Master Settings" | "Rule Settings" | "Audit Trail"; groups: Group[] };

const ORG_SETTINGS = "settings.organisation.manage";

/**
 * LBIT v6.1 §8 fixed information architecture: three top-level headings
 * (Master Settings, Rule Settings, Audit Trail), in this order, never
 * renamed. §8.2: only Location Master, User Master, Role Master and
 * Template Master may use the word "Master" — every other screen keeps a
 * plain Title Case name.
 */
export const SETTINGS_SECTIONS: Section[] = [
  {
    label: "Master Settings",
    groups: [
      {
        // §8.1–§8.8 fixed list order, no sub-heading inside Master Settings itself.
        items: [
          { key: "organisation", label: "Organisation Profile", icon: Building, tab: "organisation", permission: ORG_SETTINGS },
          { key: "subscription", label: "Subscription", icon: CreditCard, tab: "subscription", permission: ORG_SETTINGS },
          { key: "branches", label: "Location Master", icon: Building2, href: "/app/branches", permission: "branches.view" },
          { key: "users", label: "User Master", icon: UsersRound, href: "/app/users", permission: ["users.view", "doctors.view"] },
          { key: "roles", label: "Role Master", icon: ShieldCheck, href: "/app/users/roles", permission: ["roles.view", "roles.manage"] },
          {
            key: "terminology",
            label: "Terminology",
            icon: Languages,
            permission: ORG_SETTINGS,
            disabled: true,
            disabledHint: "Coming soon",
          },
          { key: "templates", label: "Template Master", icon: MessageSquareText, href: "/app/settings/templates", permission: ["templates.view", "templates.manage"] },
          // Other shared "master list" style screens, alphabetically.
          { key: "incentives", label: "Incentive Types", icon: Gift, href: "/app/settings/incentives", permission: "settings.wage.manage" },
        ],
      },
    ],
  },
  {
    label: "Rule Settings",
    groups: [
      {
        // "General" sub-label first: cross-cutting master switches.
        label: "General",
        icon: Bell,
        items: [
          // LBIT v6.1 §22.4: AI Assistant sits under Rule Settings, General. The Super Admin's
          // connections and AI Activity; who may use AI is the role tick in Role Master.
          { key: "ai-assistant", label: "AI Assistant", icon: Bot, href: "/app/settings/ai-assistant", permission: SUPER_ADMIN_ONLY },
          { key: "notifications", label: "Notifications", icon: Bell, tab: "notifications", permission: ORG_SETTINGS },
        ],
      },
      {
        label: "Attendance",
        icon: Timer,
        items: [{ key: "attendance", label: "Attendance Rules", icon: Timer, tab: "attendance", permission: ORG_SETTINGS }],
      },
      {
        label: "Scheduling",
        icon: CalendarClock,
        items: [
          { key: "requests", label: "Shift Swap & Offer", icon: Repeat, tab: "requests", permission: ORG_SETTINGS },
          { key: "approvals", label: "Approval Rules", icon: Workflow, tab: "approvals", permission: ORG_SETTINGS },
        ],
      },
      {
        label: "Pay",
        icon: IndianRupee,
        items: [{ key: "wage", label: "Wage & Tax", icon: IndianRupee, tab: "wage", permission: ORG_SETTINGS }],
      },
    ],
  },
  {
    label: "Audit Trail",
    groups: [{ items: [{ key: "activity", label: "Audit Trail", icon: ScrollText, href: "/app/activity", permission: "activity_log.view" }] }],
  },
];

/** Flattened for counting how many items a user can see (search box threshold). */
function flatten(sections: Section[]): Item[] {
  return sections.flatMap((s) => s.groups.flatMap((g) => g.items));
}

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
  const canSee = (i: Item) => [i.permission].flat().some((p) => can(user, p));

  const sections = SETTINGS_SECTIONS.map((s) => ({
    ...s,
    groups: s.groups.map((g) => ({ ...g, items: g.items.filter(canSee) })).filter((g) => g.items.length),
  })).filter((s) => s.groups.length);

  const isActive = (i: Item) => (i.tab ? activeTab === i.tab : activeHref === i.href);
  const hrefOf = (i: Item) => (i.tab ? `/app/settings?tab=${i.tab}` : i.href!);

  const visibleCount = flatten(sections).length;
  const flatGroups = sections.flatMap((s) => s.groups);
  const navId = "settings-sidebar-nav";

  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      {/* Phone: one scrollable row of items, no section/group headers. */}
      <nav aria-label="Settings sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 sm:hidden">
        {flatGroups.flatMap((g) =>
          g.items.map((i) =>
            i.disabled ? (
              <span
                key={i.key}
                aria-disabled="true"
                className="flex whitespace-nowrap items-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground/50"
              >
                {i.label}
                {i.disabledHint ? <span className="text-[10px] uppercase tracking-wide">({i.disabledHint})</span> : null}
              </span>
            ) : (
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
            ),
          ),
        )}
      </nav>

      {/* Tablet and up: sectioned, grouped sidebar. */}
      <div className="hidden w-64 shrink-0 flex-col gap-3 sm:flex">
        {visibleCount > 6 ? <SettingsSearch navId={navId} /> : null}

        <nav id={navId} aria-label="Settings sections" className="flex flex-col gap-6 self-start rounded-xl border bg-card p-3">
          {sections.map((s) => (
            <div key={s.label} data-settings-section className="flex flex-col gap-3">
              <h1 className="px-1 font-heading text-xs font-bold uppercase tracking-wide text-muted-foreground">{s.label}</h1>
              <div className="flex flex-col gap-4">
                {s.groups.map((g, gi) => (
                  <div key={g.label ?? `${s.label}-${gi}`} data-settings-group className="flex flex-col gap-1.5">
                    {g.label ? (
                      <h2 className="flex items-center gap-2 px-1 font-heading text-sm font-semibold text-foreground">
                        {g.icon ? (
                          <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                            <g.icon className="size-3.5" />
                          </span>
                        ) : null}
                        {g.label}
                      </h2>
                    ) : null}
                    <ul className={cn("flex flex-col gap-0.5", g.label ? "ml-4 border-l pl-2" : undefined)}>
                      {g.items.map((i) =>
                        i.disabled ? (
                          <li key={i.key} data-settings-item data-settings-label={i.label}>
                            <span
                              aria-disabled="true"
                              title={i.disabledHint}
                              className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground/50"
                            >
                              <i.icon className="size-4 shrink-0" />
                              {i.label}
                              {i.disabledHint ? <span className="ml-auto text-[10px] uppercase tracking-wide">{i.disabledHint}</span> : null}
                            </span>
                          </li>
                        ) : (
                          <li key={i.key} data-settings-item data-settings-label={i.label}>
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
                        ),
                      )}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-6">{children}</div>
    </div>
  );
}
