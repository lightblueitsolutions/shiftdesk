"use client";

import { useEffect, useState } from "react";

/** A ticking clock, read in the organisation's own time zone. */
export function LiveClock({ timeZone, hour12 = false }: { timeZone: string; hour12?: boolean }) {
  const format = (d: Date) =>
    hour12
      ? new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(d)
      : new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(d);

  // The initial value is read at render time, same as the server would read
  // it, so there is nothing to reconcile on mount beyond the usual one-second
  // drift a suppressed hydration warning covers.
  const [now, setNow] = useState(() => format(new Date()));
  useEffect(() => {
    const id = setInterval(() => setNow(format(new Date())), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeZone, hour12]);

  return (
    <div suppressHydrationWarning className="font-mono text-4xl font-semibold tabular-nums tracking-tight">
      {now}
    </div>
  );
}
