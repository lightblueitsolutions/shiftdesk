import Link from "next/link";

import { cn } from "@/lib/utils";

/** Users and Roles share one sidebar entry; these tabs switch between them. */
export function UsersTabs({ current, showRoles }: { current: "users" | "roles"; showRoles: boolean }) {
  if (!showRoles) return null;
  const tab = (key: "users" | "roles", href: string, label: string) => (
    <Link
      href={href}
      aria-current={current === key ? "page" : undefined}
      className={cn(
        "-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
        current === key
          ? "border-primary text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Users and roles" className="flex gap-6 border-b">
      {tab("users", "/app/users", "Users")}
      {tab("roles", "/app/users/roles", "Roles")}
    </nav>
  );
}
