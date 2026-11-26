"use client";

import { ChevronDown, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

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

/** The desktop menu: headings in the top bar, each dropping its screens on hover. */
export function TopNav({ menu }: { menu: NavMenu[] }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Main navigation" className="hidden h-full items-stretch lg:flex">
      {menu.map((item) => {
        const active = isMenuActive(item, pathname);
        const hasPanel = (item.children?.length ?? 0) > 0;
        return (
          <div key={item.label} className="group relative flex">
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              aria-haspopup={hasPanel ? "true" : undefined}
              className={cn(
                "flex h-[63px] items-center gap-1 whitespace-nowrap border-b-2 px-2.5 text-sm font-medium outline-none transition-colors xl:px-3",
                "group-hover:text-primary focus-visible:text-primary",
                // The active-tab underline is the solid teal accent, not the
                // teal tint `--accent` resolves to for hover/selection.
                active ? "border-[var(--teal)] font-semibold text-primary" : "border-transparent text-muted-foreground",
              )}
            >
              {item.label}
              {hasPanel ? <ChevronDown className="size-2.5 stroke-3 opacity-70" /> : null}
            </Link>
            {hasPanel ? (
              <HoverPanel>
                {item.children!.map((link) => (
                  <PanelLink key={link.href} link={link} pathname={pathname} />
                ))}
              </HoverPanel>
            ) : null}
          </div>
        );
      })}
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
