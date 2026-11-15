"use client";

import * as Icons from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PRIMARY_SEGMENTS, type NavModule } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function NavIcon({ name, className }: { name: string; className?: string }) {
  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[name];
  return Icon ? <Icon className={cn("size-4 shrink-0", className)} /> : null;
}

/**
 * "/app" would otherwise prefix-match every module, so the dashboard is only
 * current on an exact match.
 */
function useIsActive() {
  const pathname = usePathname();
  return (item: NavModule) =>
    item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
}

/**
 * The desktop menu: a row of tabs for the everyday modules and a "More" menu
 * for the ones set up once and visited rarely. Only the modules the user's
 * role can reach are passed in, so both halves shrink with the role.
 */
export function TopNav({
  modules,
  settings,
}: {
  modules: NavModule[];
  settings: NavModule | null;
}) {
  const isActive = useIsActive();
  const primary = modules.filter((m) => PRIMARY_SEGMENTS.has(m.segment));
  const secondary = modules.filter((m) => !PRIMARY_SEGMENTS.has(m.segment));
  const moreActive = [...secondary, ...(settings ? [settings] : [])].some(isActive);

  return (
    <nav aria-label="Main navigation" className="hidden border-b bg-card lg:block">
      <div className="mx-auto flex max-w-screen-2xl items-center gap-1 px-4 lg:px-6">
        {primary.map((item) => (
          <TabLink key={item.href} item={item} active={isActive(item)} />
        ))}

        {secondary.length > 0 || settings ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "-mb-px flex items-center gap-1.5 border-b-2 px-3 py-3 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50",
                moreActive
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              More
              <Icons.ChevronDown className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-56">
              {secondary.map((item) => (
                <DropdownMenuItem key={item.href} asChild>
                  <Link href={item.href} aria-current={isActive(item) ? "page" : undefined}>
                    <NavIcon name={item.icon} />
                    {item.label}
                  </Link>
                </DropdownMenuItem>
              ))}
              {settings ? (
                <>
                  {secondary.length > 0 ? <DropdownMenuSeparator /> : null}
                  <DropdownMenuItem asChild>
                    <Link href={settings.href} aria-current={isActive(settings) ? "page" : undefined}>
                      <NavIcon name={settings.icon} />
                      {settings.label}
                    </Link>
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </nav>
  );
}

function TabLink({ item, active }: { item: NavModule; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-2.5 py-3 text-sm font-medium transition-colors xl:px-3",
        active
          ? "border-primary text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {/* Icons only from xl up: at 1024px the eight labels need the room. */}
      <NavIcon name={item.icon} className={cn("hidden xl:block", active && "text-primary")} />
      {item.label}
    </Link>
  );
}

/** The full list, for the drawer on screens too narrow for the tab row. */
export function DrawerNav({
  modules,
  settings,
}: {
  modules: NavModule[];
  settings: NavModule | null;
}) {
  const isActive = useIsActive();

  return (
    <nav
      aria-label="Main navigation"
      className="flex h-full w-72 max-w-[85vw] flex-col gap-4 border-r bg-card px-3 py-4"
    >
      <Link href="/app" className="px-2 py-1">
        <ShiftDeskWordmark />
      </Link>

      <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {[...modules, ...(settings ? [settings] : [])].map((item) => {
          const active = isActive(item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-secondary hover:text-secondary-foreground",
              )}
            >
              <NavIcon name={item.icon} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
