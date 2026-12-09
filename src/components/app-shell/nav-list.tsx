"use client";

import { ChevronDown, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import { signOut } from "@/lib/auth/sign-out";
import type { NavLink, NavMenu } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** The dashboard is "/app", which every path starts with, so it only matches exactly. */
export function isMenuActive(menu: NavMenu, pathname: string) {
  if (menu.href === "/app" && menu.matches.length === 0) return pathname === "/app";
  return menu.matches.some((m) => pathname === m || pathname.startsWith(`${m}/`));
}

function isLinkActive(link: NavLink, pathname: string) {
  return !link.href.includes("?") && link.href === pathname;
}

/**
 * The panel under a heading. It opens on hover, as in the approved mockup,
 * and also on keyboard focus so the menu works without a mouse. `top-full`
 * with no gap keeps the pointer inside the item while it travels down.
 */
export function HoverPanel({
  children,
  align = "left",
  className,
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "invisible absolute top-full z-60 min-w-[210px] -translate-y-1.5 rounded-[10px] border bg-popover p-1.5 opacity-0 shadow-[var(--shadow-menu)] transition-[opacity,transform,visibility] duration-150",
        "group-hover:visible group-hover:translate-y-0 group-hover:opacity-100",
        "group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100",
        align === "right" ? "right-0" : "left-0",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function PanelLink({ link, pathname }: { link: NavLink; pathname: string }) {
  const active = isLinkActive(link, pathname);
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "block whitespace-nowrap rounded-[7px] px-3 py-[9px] text-[13.5px] text-foreground outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:bg-muted focus-visible:text-primary",
        active && "font-semibold text-primary",
      )}
    >
      {link.label}
    </Link>
  );
}

/** How long a dropdown stays open after the pointer leaves it or its heading, so crossing the small gap between the two (or a shaky hand) doesn't close it. */
const CLOSE_DELAY_MS = 200;

const moduleHeadingClass = (active: boolean) =>
  cn(
    "flex h-[63px] items-center gap-1 whitespace-nowrap border-b-2 px-2.5 text-sm font-medium outline-none transition-colors xl:px-3",
    "hover:text-primary focus-visible:text-primary",
    // The active-tab underline is the solid teal accent, not the
    // teal tint `--accent` resolves to for hover/selection.
    active ? "border-[var(--teal)] font-semibold text-primary" : "border-transparent text-muted-foreground",
  );

/**
 * One heading in the module menu. The scroll lane it sits in (PR #64's
 * `overflow-x-auto` on the nav's wrapper) clips anything positioned relative
 * to it, so unlike the account menu's `HoverPanel`, this dropdown is placed
 * with viewport `fixed` coordinates taken from the heading's own rect —
 * `fixed` positioning isn't clipped by an ancestor's `overflow`. Opening is
 * still driven by hover and by focus (for the keyboard), just computed in
 * JS instead of in CSS so a close can be delayed.
 *
 * Open state is controlled by `TopNav` rather than owned here: switching
 * from one heading to another has to be instant (no two panels visible at
 * once mid-crossing), while leaving the nav entirely still gets the usual
 * close delay. Only `TopNav` can tell those two cases apart.
 */
function ModuleMenuItem({
  item,
  pathname,
  open,
  onOpen,
  onScheduleClose,
}: {
  item: NavMenu;
  pathname: string;
  open: boolean;
  onOpen: () => void;
  onScheduleClose: () => void;
}) {
  const active = isMenuActive(item, pathname);
  const hasPanel = (item.children?.length ?? 0) > 0;
  const triggerRef = useRef<HTMLAnchorElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  const openPanel = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) setPosition({ top: rect.bottom, left: rect.left });
    onOpen();
  };

  // Keeps the panel under its heading if the nav lane scrolls, or the
  // window resizes, while it's open.
  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect) setPosition({ top: rect.bottom, left: rect.left });
    };
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open]);

  if (!hasPanel) {
    return (
      <Link href={item.href} aria-current={active ? "page" : undefined} className={moduleHeadingClass(active)}>
        {item.label}
      </Link>
    );
  }

  return (
    <div
      className="relative flex"
      onMouseEnter={openPanel}
      onMouseLeave={onScheduleClose}
      onFocus={openPanel}
      onBlur={onScheduleClose}
    >
      <Link
        ref={triggerRef}
        href={item.href}
        aria-current={active ? "page" : undefined}
        aria-haspopup="true"
        aria-expanded={open}
        className={moduleHeadingClass(active)}
      >
        {item.label}
        <ChevronDown className="size-2.5 stroke-3 opacity-70" />
      </Link>
      {open && position ? (
        <div
          role="menu"
          style={{ position: "fixed", top: position.top, left: position.left }}
          className="z-60 min-w-[210px] animate-in fade-in-0 zoom-in-95 rounded-[10px] border bg-popover p-1.5 shadow-[var(--shadow-menu)] duration-150"
        >
          {item.children!.map((link) => (
            <PanelLink key={link.href} link={link} pathname={pathname} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The desktop menu: headings in the top bar, each dropping its screens on
 * hover. Exactly one heading's panel is open at a time: opening a new one
 * sets `openLabel` straight away (clearing any pending close), so swapping
 * between headings never leaves the outgoing and incoming panels visible
 * together. The close delay only fires when the pointer leaves the nav
 * without landing on another heading.
 */
export function TopNav({ menu }: { menu: NavMenu[] }) {
  const pathname = usePathname();
  const [openLabel, setOpenLabel] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = () => {
    if (closeTimer.current !== null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const openMenu = (label: string) => {
    clearCloseTimer();
    setOpenLabel(label);
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setOpenLabel(null), CLOSE_DELAY_MS);
  };

  // Unmounting mid-delay would otherwise leave a dangling timer.
  useEffect(() => clearCloseTimer, []);

  return (
    <nav aria-label="Main navigation" className="hidden h-full items-stretch lg:flex">
      {menu.map((item) => (
        <ModuleMenuItem
          key={item.label}
          item={item}
          pathname={pathname}
          open={openLabel === item.label}
          onOpen={() => openMenu(item.label)}
          onScheduleClose={scheduleClose}
        />
      ))}
    </nav>
  );
}

/** The full menu, for the drawer on screens too narrow for the top bar. */
export function DrawerNav({ menu, admin }: { menu: NavMenu[]; admin: NavMenu | null }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="flex h-full w-72 max-w-[85vw] flex-col gap-4 border-r bg-card px-3 py-4"
    >
      <Link href="/app" className="px-2 py-1">
        <ShiftDeskWordmark />
      </Link>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto">
        {[...menu, ...(admin ? [admin] : [])].map((item) => {
          const active = isMenuActive(item, pathname);
          // The settings gear is a single destination with its own landing
          // page of categories, not a flyout of unrelated pages — unlike the
          // module headings, it never expands into a sub-link list here.
          const links = item === admin ? [] : item.children ?? [];
          return (
            <div key={item.label} className="flex flex-col gap-0.5">
              <Link
                href={item.href}
                aria-current={active && links.length === 0 ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-semibold transition-colors hover:bg-muted",
                  active ? "text-primary" : "text-foreground",
                )}
              >
                {item.label}
              </Link>
              {links.map((link) => {
                const current = isLinkActive(link, pathname);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "rounded-md py-1.5 pl-6 pr-3 text-sm transition-colors hover:bg-muted hover:text-primary",
                      current ? "font-medium text-primary" : "text-muted-foreground",
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </div>
      {/*
        The account menu opens on hover, which a phone can't do, so the
        mobile menu had no way to sign out (Demo audit 2.20).
      */}
      <button
        type="button"
        onClick={() => void signOut()}
        className="flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-semibold text-destructive transition-colors hover:bg-destructive/10"
      >
        <LogOut className="size-4" />
        Sign out
      </button>
    </nav>
  );
}
