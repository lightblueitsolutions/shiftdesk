"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";

import type { NavMenu } from "@/lib/navigation";
import type { NotificationItem } from "@/lib/notifications/data";
import { cn } from "@/lib/utils";

import { ShiftPayPreview } from "@/components/shift-pay-preview";

import type { BranchOption } from "./branch-selector";
import { DrawerNav } from "./nav-list";
import { PushPrompt } from "./push-prompt";
import { TopBar } from "./top-bar";
import { UpdateButton } from "./update-button";

type AppShellProps = {
  menu: NavMenu[];
  admin: NavMenu | null;
  fullName: string;
  employeeId: string | null;
  username: string;
  entityName: string;
  branches: BranchOption[];
  selectedBranchId: string | null;
  canViewAllBranches: boolean;
  notifications: NotificationItem[];
  timeZone: string;
  /** Whether to show the account menu's MCP entry. */
  showMcp: boolean;
  children: React.ReactNode;
};

/**
 * Top-bar layout: one row holding brand, branch, the module menu with its
 * hover drop-downs, settings and account. There is no sidebar — the product
 * owner chose a top bar. Below the lg breakpoint the menu gives way to a
 * drawer opened from the menu button.
 */
export function AppShell({ menu, admin, children, ...bar }: AppShellProps) {
  const [navOpen, setNavOpen] = useState(false);
  const navId = useId();
  const pathname = usePathname();

  // Close the drawer whenever the route changes, so following a link in it
  // never leaves it covering the page that link opened.
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setNavOpen(false);
  }

  // A drop-down opened by focus stays open while its link keeps focus, so a
  // finished navigation lets go of it.
  useEffect(() => {
    const el = document.activeElement;
    if (el instanceof HTMLElement && el.closest("header")) el.blur();
  }, [pathname]);

  // Escape closes the drawer, which is what anyone who has used one expects.
  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <UpdateButton />
      <PushPrompt />
      <ShiftPayPreview />
      <header className="sticky top-0 z-30" data-print="hide">
        <TopBar {...bar} menu={menu} admin={admin} navOpen={navOpen} navId={navId} onOpenNav={() => setNavOpen(true)} />
      </header>

      {/*
        Off-canvas below lg. It stays mounted so the close transition runs,
        which means a closed drawer is still in the page: translated off-screen
        but focusable. `inert` takes it out of the tab order and the
        accessibility tree, or the first Tab on a phone would land on a link
        nobody can see.
      */}
      <div
        id={navId}
        inert={!navOpen}
        className={cn(
          "fixed inset-0 z-40 lg:hidden",
          navOpen ? "pointer-events-auto" : "pointer-events-none",
        )}
      >
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setNavOpen(false)}
          className={cn(
            "absolute inset-0 bg-foreground/40 transition-opacity",
            navOpen ? "opacity-100" : "opacity-0",
          )}
        />
        <div
          className={cn(
            "absolute inset-y-0 left-0 transition-transform duration-200",
            navOpen ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <DrawerNav menu={menu} admin={admin} />
        </div>
      </div>

      {/* Centered content on `bg`, per the layout spec (max-width 1360px). */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
