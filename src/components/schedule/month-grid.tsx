import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { addDays, weekStartOf } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type MonthEntry = {
  key: string;
  text: string;
  sub?: string;
  href?: string | null;
  tone?: "working" | "leave" | "off" | "draft";
};

/** "2026-11" → first and last day, plus the Sunday-to-Saturday grid covering it. */
export function monthRange(month: string) {
  const first = `${month}-01`;
  const next = new Date(`${first}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const last = addDays(next.toISOString().slice(0, 10), -1);
  const gridStart = weekStartOf(first);
  const gridEnd = addDays(weekStartOf(last), 6);
  const days: string[] = [];
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d);
  return { first, last, days };
}

export function shiftMonth(month: string, by: number): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}

export function isMonth(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
}

/** A Sunday-first month calendar. */
export function MonthGrid({
  month,
  today,
  entries,
  hrefFor,
  addHref,
}: {
  month: string;
  today: string;
  entries: Map<string, MonthEntry[]>;
  hrefFor: (month: string) => string;
  addHref?: (date: string) => string;
}) {
  const { days } = monthRange(month);
  const title = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button asChild variant="outline" size="icon" aria-label="Previous month">
          <Link href={hrefFor(shiftMonth(month, -1))}>
            <ChevronLeft />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={hrefFor(today.slice(0, 7))}>This month</Link>
        </Button>
        <Button asChild variant="outline" size="icon" aria-label="Next month">
          <Link href={hrefFor(shiftMonth(month, 1))}>
            <ChevronRight />
          </Link>
        </Button>
        <span className="font-heading text-base font-semibold">{title}</span>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <div className="grid min-w-[840px] grid-cols-7">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="border-b bg-muted/40 px-2 py-1.5 text-xs font-medium">
              {d}
            </div>
          ))}
          {days.map((d) => {
            const inMonth = d.startsWith(month);
            const list = entries.get(d) ?? [];
            return (
              <div
                key={d}
                className={cn(
                  "flex min-h-28 flex-col gap-1 border-b border-r p-1.5 text-xs [&:nth-child(7n)]:border-r-0",
                  !inMonth && "bg-muted/30 text-muted-foreground",
                  d === today && "bg-primary/5",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cn("font-medium", d === today && "text-primary")}>{Number(d.slice(8))}</span>
                  {addHref && inMonth ? (
                    <Link href={addHref(d)} aria-label={`Add a shift on ${d}`} className="rounded p-0.5 text-muted-foreground hover:bg-secondary">
                      <Plus className="size-3.5" />
                    </Link>
                  ) : null}
                </div>
                {list.map((e) => {
                  const cls = cn(
                    "block rounded border px-1.5 py-0.5 leading-tight",
                    e.tone === "working" && "border-primary/40 bg-primary/5",
                    e.tone === "draft" && "border-dashed border-primary/40",
                    e.tone === "leave" && "border-amber-400/60 bg-amber-50 dark:bg-amber-950/30",
                    e.tone === "off" && "bg-muted/40 text-muted-foreground",
                  );
                  const body = (
                    <>
                      <span className="block truncate font-medium">{e.text}</span>
                      {e.sub ? <span className="block truncate text-[11px] text-muted-foreground">{e.sub}</span> : null}
                    </>
                  );
                  return e.href ? (
                    <Link key={e.key} href={e.href} className={cn(cls, "hover:border-primary")}>
                      {body}
                    </Link>
                  ) : (
                    <div key={e.key} className={cls}>
                      {body}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
