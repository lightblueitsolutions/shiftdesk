"use client";

import { ChevronDown, LogOut, Menu, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import { signOut } from "@/lib/auth/sign-out";
import type { NavMenu } from "@/lib/navigation";
import { cn } from "@/lib/utils";

import { BranchSelector, type BranchOption } from "./branch-selector";
import { ClockPill } from "./clock-pill";
import { HoverPanel, PanelLink, TopNav, isMenuActive } from "./nav-list";
import { PushBell } from "./push-bell";

export type TopBarProps = {
  menu: NavMenu[];
  admin: NavMenu | null;
  fullName: string;
  username: string;
  entityName: string;
  orgId: number;
  branches: BranchOption[];
  selectedBranchId: string | null;
  navOpen: boolean;
  navId: string;
  onOpenNav: () => void;
};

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
  username,
  entityName,
  orgId,
  branches,
  selectedBranchId,
  navOpen,
  navId,
  onOpenNav,
}: TopBarProps) {
  const pathname = usePathname();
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

      {branches.length > 1 ? (
        <div className="hidden sm:flex lg:hidden xl:flex">
          <BranchSelector branches={branches} selectedBranchId={selectedBranchId} />
        </div>
      ) : (
        <span className="hidden min-w-0 shrink-0 items-center gap-2 rounded-lg border bg-muted/60 px-2.5 py-1.5 text-[13px] sm:flex lg:hidden xl:flex">
          <span className="font-mono text-xs text-muted-foreground">{orgId}</span>
          <span className="max-w-32 truncate font-semibold text-foreground">
            {branches[0]?.shortName ?? "No branches"}
          </span>
        </span>
      )}

      <TopNav menu={menu} />

      <div className="flex-1" />

      <ClockPill />

      <PushBell />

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
          <span className="hidden sm:inline">
            {firstName} <span className="text-muted-foreground">•</span> {initials(fullName)}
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
          <PanelLink link={{ label: "Change Password", href: "/change-password", permission: "" }} pathname={pathname} />
          {admin ? <PanelLink link={{ label: "Settings", href: admin.href, permission: "" }} pathname={pathname} /> : null}
        </HoverPanel>
      </div>

      {/* Pulled out of the account dropdown: one click, no confirmation, as asked. */}
      <button
        type="button"
        onClick={() => void signOut()}
        aria-label="Logout"
        title="Logout"
        className="flex size-9 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10"
      >
        <LogOut className="size-[18px]" />
      </button>
    </div>
  );
}
