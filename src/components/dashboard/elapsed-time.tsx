"use client";

import { ClockPlaceholder } from "@/components/clock-placeholder";
import { formatElapsed } from "@/lib/duration";
import { useNow } from "@/lib/use-now";

/**
 * Ticks every second, counting up from `sinceIso` — the time since check-in.
 * The clock is only read in the browser; until then a dashed placeholder
 * holds its place.
 */
export function ElapsedSince({ sinceIso, className }: { sinceIso: string; className?: string }) {
  const now = useNow();
  const since = new Date(sinceIso).getTime();

  return (
    <div className={className ?? "font-mono text-4xl font-semibold tabular-nums tracking-tight"}>
      {now === null ? <ClockPlaceholder size="0:00:00" text="-:--:--" /> : formatElapsed((now - since) / 1000)}
    </div>
  );
}
