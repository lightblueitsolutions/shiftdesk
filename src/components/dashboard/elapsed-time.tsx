"use client";

import { useEffect, useState } from "react";

import { formatElapsed } from "@/lib/duration";

/** Ticks every second, counting up from `sinceIso` — the time since check-in. */
export function ElapsedSince({ sinceIso, className }: { sinceIso: string; className?: string }) {
  const since = new Date(sinceIso).getTime();
  const [elapsed, setElapsed] = useState(() => (Date.now() - since) / 1000);
  useEffect(() => {
    const id = setInterval(() => setElapsed((Date.now() - since) / 1000), 1000);
    return () => clearInterval(id);
  }, [since]);

  return (
    <div suppressHydrationWarning className={className ?? "font-mono text-4xl font-semibold tabular-nums tracking-tight"}>
      {formatElapsed(elapsed)}
    </div>
  );
}
