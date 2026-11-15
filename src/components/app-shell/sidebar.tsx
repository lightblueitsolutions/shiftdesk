"use client";

import * as Icons from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import type { NavModule } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function NavIcon({ name }: { name: string }) {
  const Icon = (Icons as unknown as Record<string, Icons.LucideIcon>)[name];
  return Icon ? <Icon className="size-4 shrink-0" /> : null;
}

function NavLink({ item, active }: { item: NavModule; active: boolean }) {
  return (
    <Link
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
}

export function Sidebar({
  modules,
  settings,
  label,
}: {
  modules: NavModule[];
  settings: NavModule | null;
  label: string;
}) {
  const pathname = usePathname();

  // "/app" would otherwise prefix-match every module, so the dashboard is
  // only current on an exact match.
  const isActive = (item: NavModule) =>
    item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);

  return (
    <nav
      aria-label={label}
      className="flex h-full w-64 flex-col gap-4 border-r bg-card px-3 py-4"
    >
      <Link href="/app" className="px-2 py-1">
        <ShiftDeskWordmark />
      </Link>

      <div className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {modules.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(item)} />
        ))}
      </div>

      {settings ? (
        <div className="border-t pt-3">
          <NavLink item={settings} active={isActive(settings)} />
        </div>
      ) : null}
    </nav>
  );
}
