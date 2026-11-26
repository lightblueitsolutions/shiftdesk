"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";

import { Badge, EmptyState } from "@/components/ui/page-header";
import { checkOutAction } from "@/lib/timesheets/actions";

export type BoardRow = {
  shiftId: string;
  doctorName: string;
  branchName: string;
  start: string;
  end: string;
  clockedInAt: string | null;
  /** Still checked in past the org's "forgot to check out" limit. */
  overdue: boolean;
};

/** Dashboard panel: who is checked in right now, and who had a shift and never showed. */
export function WhosWorking({
  working,
  noShow,
  canClockOut,
  returnTo,
}: {
  working: BoardRow[];
  noShow: BoardRow[];
  canClockOut: boolean;
  returnTo: string;
}) {
  const [tab, setTab] = useState<"working" | "noshow">("working");
  const rows = tab === "working" ? working : noShow;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-4 border-b text-sm font-medium">
        <button
          type="button"
          onClick={() => setTab("working")}
          aria-current={tab === "working" ? "page" : undefined}
          className={`-mb-px border-b-2 pb-2 transition-colors ${tab === "working" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          Who&apos;s working
        </button>
        <button
          type="button"
          onClick={() => setTab("noshow")}
          aria-current={tab === "noshow" ? "page" : undefined}
          className={`-mb-px border-b-2 pb-2 transition-colors ${tab === "noshow" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          No show{noShow.length ? ` (${noShow.length})` : ""}
        </button>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={tab === "working" ? "Nobody checked in yet" : "No one missing"}
          description={tab === "working" ? "Doctors who check in today appear here." : "Everyone whose shift has started has checked in."}
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.shiftId} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
              <div className="min-w-0">
                <div className="truncate font-medium">{r.doctorName}</div>
                <div className="text-xs text-muted-foreground">
                  {r.branchName} · {r.start} – {r.end}
                </div>
              </div>
              {tab === "working" ? (
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  <Badge tone={r.overdue ? "warning" : "positive"}>IN · {r.clockedInAt}</Badge>
                  {r.overdue ? (
                    // Past the limit the counter must enter the real time,
                    // not press "now" and pay the gap as overtime.
                    <Link
                      href={`/app/timesheets/${r.shiftId}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--amber)] bg-[var(--amber-bg)] px-2 py-1 text-xs font-medium text-[var(--amber)] hover:opacity-90"
                    >
                      Forgot to check out? Correct
                    </Link>
                  ) : canClockOut ? (
                    <form action={checkOutAction.bind(null, r.shiftId)}>
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <button type="submit" className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted">
                        <LogOut className="size-3.5" />
                        Clock out
                      </button>
                    </form>
                  ) : null}
                </div>
              ) : (
                <Badge tone="danger">Not checked in</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
