"use client";

import { useEffect, useState } from "react";

/** A ticking HH:MM:SS, read in the organisation's own time zone. */
export function LiveClock({ timeZone }: { timeZone: string }) {
  const format = (d: Date) =>
    new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(d);

  // The initial value is read at render time, same as the server would read
  // it, so there is nothing to reconcile on mount beyond the usual one-second
  // drift a suppressed hydration warning covers.
  const [now, setNow] = useState(() => format(new Date()));
  useEffect(() => {
    const id = setInterval(() => setNow(format(new Date())), 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeZone]);

  return (
    <div suppressHydrationWarning className="font-mono text-4xl font-semibold tabular-nums tracking-tight">
      {now}
    </div>
  );
}
