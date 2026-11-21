"use client";

import { useEffect, useState } from "react";

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** "H:MM:SS" (or "MM:SS" under an hour) from a count of whole seconds. */
export function formatElapsed(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** "6h 2m" — for a completed span, not ticking. */
export function formatDurationWorked(startIso: string, endIso: string) {
  const minutes = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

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
