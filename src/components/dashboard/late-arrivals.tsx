"use client";

import { useState } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type LateArrivalRow = {
  shiftId: string;
  doctorName: string;
  scheduled: string;
  actual: string;
  lateMinutes: number;
  /** Covered by the branch's waiver quota: the lateness carries no pay deduction. */
  waived: boolean;
};

export function LateArrivals({ rows }: { rows: LateArrivalRow[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Late Arrivals</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          disabled={rows.length === 0}
          aria-expanded={open}
          className="flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-left transition-colors hover:bg-muted/60 disabled:cursor-default disabled:hover:bg-transparent"
        >
          <span className="text-sm text-muted-foreground">Late check-ins today</span>
          <span className="text-2xl font-semibold tabular-nums">{rows.length}</span>
        </button>

        {open && rows.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {rows.map((r) => (
              <li
                key={r.shiftId}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm",
                  r.waived && "border-transparent bg-muted/50",
                )}
              >
                <span className={cn("font-medium", r.waived && "text-muted-foreground")}>{r.doctorName}</span>
                <span className={cn("text-xs text-right", r.waived && "text-muted-foreground")}>
                  {r.scheduled} → {r.actual} · {r.lateMinutes} min late
                  {r.waived ? " · waived" : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
