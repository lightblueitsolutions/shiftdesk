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

/**
 * One absolute style for every line: the clock time today, otherwise the
 * date and time. "1h ago" next to "24 Nov" read as two systems and didn't
 * match the Decided time on the request (audit 2.20).
 */
function when(iso: string, timeZone: string) {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" }).format(at);
  if (day(at) === day(new Date())) return time;
  return `${new Intl.DateTimeFormat("en-IN", { timeZone, day: "numeric", month: "short" }).format(at)}, ${time}`;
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
          {items.length ? (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-primary">{items.length}</span>
          ) : null}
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
                  <span className="w-24 shrink-0 text-right text-xs tabular-nums text-muted-foreground" suppressHydrationWarning>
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
