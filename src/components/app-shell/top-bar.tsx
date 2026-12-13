"use client";

import { Bell, ChevronDown, LogOut, Menu, RotateCw, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import { signOut } from "@/lib/auth/sign-out";
import { formatInstantDate } from "@/lib/dates";
import type { NavMenu } from "@/lib/navigation";
import type { NotificationItem, NotificationTone } from "@/lib/notifications/data";
import { cn } from "@/lib/utils";

import { BranchSelector, type BranchOption } from "./branch-selector";
import { ClockPill } from "./clock-pill";
import { HoverPanel, PanelLink, TopNav, isMenuActive } from "./nav-list";

export type TopBarProps = {
  menu: NavMenu[];
  admin: NavMenu | null;
  fullName: string;
  /** Optional employee code. Shown in place of initials when set. */
  employeeId: string | null;
  username: string;
  entityName: string;
  branches: BranchOption[];
  selectedBranchId: string | null;
  canViewAllBranches: boolean;
  /** Same feed as the dashboard's Notifications tile (§9.2): last 7 days, newest first. */
  notifications: NotificationItem[];
  timeZone: string;
  /** LBIT v6.1 §22.6: show "AI Assistant" in the account menu. */
  aiAssistant: boolean;
  navOpen: boolean;
  navId: string;
  onOpenNav: () => void;
};

const DOT: Record<NotificationTone, string> = {
  positive: "bg-[var(--green)]",
  info: "bg-[var(--teal)]",
  warning: "bg-[var(--amber)]",
  danger: "bg-[var(--red)]",
  neutral: "bg-[var(--track-off)]",
};

function when(iso: string, timeZone: string) {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" }).format(at);
  if (day(at) === day(new Date())) return time;
  return `${formatInstantDate(at, timeZone)}, ${time}`;
}

/**
 * The top bar's bell: same feed as the dashboard's Notifications tile, just
 * reachable from every authenticated page (§9.2). There is no read/unread
 * tracking anywhere in the data model yet, so the badge is the count of
 * updates from the last 7 days — identical to the number the tile itself
 * shows next to its title — rather than a invented "unread" state.
 */
function NotificationsBell({ items, timeZone }: { items: NotificationItem[]; timeZone: string }) {
  return (
    <div className="group relative flex h-full items-center">
      <button
        type="button"
        aria-haspopup="true"
        aria-label={items.length ? `Notifications, ${items.length} recent` : "Notifications"}
        className="relative flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:bg-muted"
      >
        <Bell className="size-[18px]" />
        {items.length ? (
          <span className="absolute right-0.5 top-0.5 flex min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-[16px] text-primary-foreground">
            {items.length > 9 ? "9+" : items.length}
          </span>
        ) : null}
      </button>
      <HoverPanel align="right" className="min-w-[280px] max-w-[340px] p-1">
        <div className="px-2.5 pb-1.5 pt-1 text-xs font-semibold text-muted-foreground">Notifications</div>
        {items.length ? (
          <ul className="flex max-h-80 flex-col divide-y divide-border overflow-y-auto">
            {items.map((n) => (
              <li key={n.key}>
                <Link href={n.href} className="flex items-start gap-2 rounded-md px-2.5 py-2 text-[13px] transition-colors hover:bg-muted/60">
                  <span className={cn("mt-1 size-2 shrink-0 rounded-full", DOT[n.tone])} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block">{n.text}</span>
                    <span className="text-xs text-muted-foreground" suppressHydrationWarning>
                      {when(n.at, timeZone)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2.5 py-2 text-sm text-muted-foreground">No updates in the last 7 days.</p>
        )}
      </HoverPanel>
    </div>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

/**
 * One 64px row, as in the approved mockup: brand, branch, the module menu with
 * hover drop-downs, then the settings gear and the account menu.
 */
export function TopBar({
  menu,
  admin,
  fullName,
  employeeId,
  username,
  entityName,
  branches,
  selectedBranchId,
  canViewAllBranches,
  notifications,
  timeZone,
  aiAssistant,
  navOpen,
  navId,
  onOpenNav,
}: TopBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const adminActive = admin ? isMenuActive(admin, pathname) : false;
  const firstName = fullName.trim().split(/\s+/)[0] || fullName;

  return (
    <div className="flex h-16 shrink-0 items-center gap-3 border-b bg-card px-4 lg:gap-5 lg:px-6">
      <button
        type="button"
        onClick={onOpenNav}
        aria-label="Open navigation"
        aria-expanded={navOpen}
        aria-controls={navId}
        className="-ml-1 rounded-md p-2 text-muted-foreground hover:bg-secondary hover:text-secondary-foreground lg:hidden"
      >
        <Menu className="size-5" />
      </button>

      <Link href="/app" aria-label="ShiftDesk home" className="shrink-0">
        <ShiftDeskWordmark />
      </Link>

      <div className="hidden sm:flex lg:hidden xl:flex">
        <BranchSelector branches={branches} selectedBranchId={selectedBranchId} canViewAllBranches={canViewAllBranches} />
      </div>

      {/*
        The module headings are the one top-bar group whose width scales with
        how many permissions a user has, so this is the group that gives way
        first: it scrolls within its own lane rather than pushing the fixed,
        always-needed controls to its right (refresh, clock, sign out, ...)
        off the edge of the window. `min-w-0` lets the flex item actually
        shrink below its content width instead of forcing the whole bar wide.
      */}
      <div className="min-w-0 flex-1 overflow-x-auto">
        <TopNav menu={menu} />
      </div>

      {/*
        Everything from here right is fixed-width and must never be cut off
        or pushed into horizontal scroll, so the group never shrinks.
      */}
      <div className="flex shrink-0 items-center gap-1 lg:gap-2">
        {/*
          Staff mostly run this as a phone web app with no browser chrome of
          their own, so there is no native reload button to reach for. This
          one is always visible (never tucked behind an lg: breakpoint or
          inside a menu) on both the desktop and mobile layouts.
        */}
        <button
          type="button"
          onClick={() => startRefresh(() => router.refresh())}
          aria-label="Refresh"
          title="Refresh"
          disabled={isRefreshing}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:bg-muted disabled:cursor-wait disabled:opacity-70"
        >
          <RotateCw className={cn("size-[18px]", isRefreshing && "animate-spin")} />
        </button>

        <NotificationsBell items={notifications} timeZone={timeZone} />

        <ClockPill />

        {admin ? (
          <Link
            href={admin.href}
            aria-label="Settings"
            aria-current={adminActive ? "page" : undefined}
            className={cn(
              "hidden size-9 items-center justify-center rounded-lg outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:bg-muted lg:flex",
              adminActive ? "text-primary" : "text-muted-foreground",
            )}
          >
            <Settings className="size-[18px]" />
          </Link>
        ) : null}

        <div className="group relative flex h-full items-center">
          <button
            type="button"
            aria-haspopup="true"
            className="flex items-center gap-1.5 rounded-full px-1.5 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <span className="hidden whitespace-nowrap sm:inline">
              {firstName} <span className="text-muted-foreground">•</span> {employeeId || initials(fullName)}
            </span>
            <span className="flex size-[34px] items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground sm:hidden">
              {initials(fullName)}
            </span>
            <ChevronDown className="hidden size-3 text-muted-foreground sm:block" />
          </button>
          <HoverPanel align="right" className="min-w-[230px]">
            <div className="px-3 pb-2 pt-1.5">
              <div className="truncate text-sm font-semibold">{fullName}</div>
              <div className="font-mono text-xs text-muted-foreground">@{username}</div>
              <div className="mt-1 truncate text-xs text-muted-foreground">{entityName}</div>
            </div>
            <div className="mx-1 my-1 h-px bg-border" />
            {aiAssistant ? (
              <PanelLink link={{ label: "AI Assistant", href: "/app/profile/ai-assistant", permission: "" }} pathname={pathname} />
            ) : null}
            <PanelLink link={{ label: "Change Password", href: "/change-password", permission: "" }} pathname={pathname} />
            {/* Without organisation settings the gear lands on Branches; say so rather than "Settings" (audit 2.20). */}
            {admin ? (
              <PanelLink
                link={{ label: admin.href.startsWith("/app/settings") ? "Settings" : "Branches & Users", href: admin.href, permission: "" }}
                pathname={pathname}
              />
            ) : null}
            <div className="mx-1 my-1 h-px bg-border" />
            {/*
              Merged back into the account menu (was its own standalone
              button) to free up a top-bar slot and stop the sign-out control
              from being the thing that gets pushed off-screen on a narrower
              desktop window.
            */}
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex w-full items-center gap-2 whitespace-nowrap rounded-[7px] px-3 py-[9px] text-left text-[13.5px] text-destructive outline-none transition-colors hover:bg-destructive/10 focus-visible:bg-destructive/10"
            >
              <LogOut className="size-3.5" />
              Sign out
            </button>
          </HoverPanel>
        </div>
      </div>
    </div>
  );
}
