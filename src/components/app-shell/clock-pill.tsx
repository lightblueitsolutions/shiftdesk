"use client";

import { useEffect, useState } from "react";

const IST = "Asia/Kolkata";

function format(d: Date) {
  return new Intl.DateTimeFormat("en-US", { timeZone: IST, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(d);
}

/**
 * A ticking 12-hour IST clock, hardcoded to Asia/Kolkata rather than the
 * entity's own timezone — Ibrahim asked for it labelled IST specifically,
 * styled after a HomeDesk reference screenshot: solid teal pill, bold white
 * zero-padded time, a small dot before it, no "IST" text suffix.
 */
export function ClockPill() {
  const [now, setNow] = useState(() => format(new Date()));
  useEffect(() => {
    const id = setInterval(() => setNow(format(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span suppressHydrationWarning className="hidden items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-teal px-3 py-1.5 text-xs font-bold tabular-nums text-white sm:flex">
      <span className="size-1.5 shrink-0 rounded-full bg-white" />
      {now}
    </span>
  );
}
