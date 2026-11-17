import { Bell } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { NotificationItem, NotificationTone } from "@/lib/notifications/data";
import { cn } from "@/lib/utils";

const CHIP: Record<NotificationTone, string> = {
  positive: "bg-[var(--green-bg)] text-[var(--success-ink)]",
  info: "bg-[var(--teal-bg)] text-[var(--ink)]",
  warning: "bg-[var(--amber-bg)] text-[var(--amber)]",
  danger: "bg-[var(--red-bg)] text-[var(--red)]",
  neutral: "bg-[var(--neutral-bg)] text-[var(--ink-soft)]",
};

const DOT: Record<NotificationTone, string> = {
  positive: "bg-[var(--green)]",
  info: "bg-[var(--teal)]",
  warning: "bg-[var(--amber)]",
  danger: "bg-[var(--red)]",
  neutral: "bg-[var(--track-off)]",
};

function when(iso: string, timeZone: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  if (mins < 24 * 60) return `${Math.round(mins / 60)}h ago`;
  return new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" }).format(new Date(iso));
}

/**
 * The information strip above every dashboard: the latest leave, time
 * correction, swap and open-shift outcomes, one line each. It reports; the
 * Pending Approvals panel below is where anything is acted on.
 */
export function NotificationsTile({ items, timeZone }: { items: NotificationItem[]; timeZone: string }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-[var(--navy)]" aria-hidden="true" />
          <CardTitle>Notifications</CardTitle>
        </div>
        <CardDescription>Updates from the last 7 days</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {items.map((n) => (
              <li key={n.key}>
                <Link href={n.href} className="flex items-center gap-3 rounded-md px-2 py-2.5 text-sm transition-colors hover:bg-muted/60">
                  <span className={cn("size-2 shrink-0 rounded-full", DOT[n.tone])} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{n.text}</span>
                  <span className={cn("hidden shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold sm:inline", CHIP[n.tone])}>{n.kind}</span>
                  <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted-foreground" suppressHydrationWarning>
                    {when(n.at, timeZone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-2 text-sm text-muted-foreground">No updates in the last 7 days.</p>
        )}
      </CardContent>
    </Card>
  );
}
