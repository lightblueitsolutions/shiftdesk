"use client";

import { ClockPlaceholder } from "@/components/clock-placeholder";
import { useNow } from "@/lib/use-now";

const IST = "Asia/Kolkata";

function format(ms: number) {
  return new Intl.DateTimeFormat("en-US", { timeZone: IST, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(ms);
}

/**
 * A ticking 12-hour IST clock, hardcoded to Asia/Kolkata rather than the
 * entity's own timezone — Ibrahim asked for it labelled IST specifically,
 * styled after a HomeDesk reference screenshot: solid teal pill, bold white
 * zero-padded time, a small dot before it, no "IST" text suffix.
 *
 * Until the browser has read the time, a dashed placeholder sits over an
 * invisible "00:00:00 AM", so the pill already has the real clock's width and
 * nothing beside it moves when the time appears.
 */
export function ClockPill() {
  const now = useNow();

  return (
    <span className="hidden items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-teal px-3 py-1.5 text-xs font-bold tabular-nums text-white sm:flex">
      <span className="size-1.5 shrink-0 rounded-full bg-white" />
      {now === null ? <ClockPlaceholder size="00:00:00 AM" text="--:--:-- --" /> : format(now)}
    </span>
  );
}

