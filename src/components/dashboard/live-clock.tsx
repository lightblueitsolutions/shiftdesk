"use client";

import { ClockPlaceholder } from "@/components/clock-placeholder";
import { useNow } from "@/lib/use-now";

/**
 * A ticking clock, read in the organisation's own time zone. The time is only
 * read in the browser; until then a same-width dashed placeholder holds its
 * place.
 */
export function LiveClock({ timeZone, hour12 = false }: { timeZone: string; hour12?: boolean }) {
  const now = useNow();
  const format = (ms: number) =>
    hour12
      ? new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }).format(ms)
      : new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(ms);

  return (
    <div className="font-mono text-4xl font-semibold tabular-nums tracking-tight">
      {now === null ? (
        <ClockPlaceholder size={hour12 ? "00:00:00 AM" : "00:00:00"} text={hour12 ? "--:--:-- --" : "--:--:--"} />
      ) : (
        format(now)
      )}
    </div>
  );
}
