"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { getShiftPayPreviewAction } from "@/lib/wage/actions";
import type { ShiftPayPreview as Preview } from "@/lib/wage/shift-preview";

/**
 * After staff log an on-call doctor's check-in or check-out at the counter
 * (Ibrahim, 10 Dec 2026), shows what that shift is worth. Every counter
 * save redirects back to wherever it was opened from — the dashboard,
 * Timesheets, or Time Clock — carrying `?payPreview=<shiftId>` when the
 * actor may see it (src/lib/timesheets/actions.ts); mounted once in
 * AppShell so it catches that param regardless of which page it lands on.
 *
 * Reads the query string in an effect rather than with useSearchParams, so
 * it needs no Suspense boundary and never disagrees with what the server
 * rendered before hydration; `pathname` re-checks it after every redirect.
 */
export function ShiftPayPreview() {
  const router = useRouter();
  const pathname = usePathname();
  const [shiftId, setShiftId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Deferred a tick so this never runs as part of the effect's own
    // synchronous body (same reasoning as push-prompt.tsx: avoids a
    // same-tick setState cascading off mount/route-change).
    const timer = setTimeout(() => {
      const id = new URLSearchParams(window.location.search).get("payPreview");
      setShiftId(id);
      if (!id) return;
      (async () => {
        setLoading(true);
        const result = await getShiftPayPreviewAction(id);
        setPreview(result);
        setLoading(false);
      })();
    }, 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  function close() {
    const url = new URL(window.location.href);
    url.searchParams.delete("payPreview");
    router.replace(url.pathname + url.search, { scroll: false });
    setShiftId(null);
    setPreview(null);
  }

  // Nothing to show: no param, no permission (null), or the doctor isn't on-call (also null).
  if (!shiftId || (!loading && preview === null)) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shift pay"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/40 p-4"
      onClick={close}
    >
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
        {loading ? (
          <p className="text-sm text-muted-foreground">Calculating…</p>
        ) : preview && !preview.ok ? (
          <>
            <h2 className="font-heading text-lg font-semibold">Shift pay</h2>
            <p className="text-sm text-muted-foreground">{preview.reason}</p>
            <div className="flex justify-end">
              <Button type="button" variant="outline" size="sm" onClick={close}>
                Close
              </Button>
            </div>
          </>
        ) : preview && preview.ok ? (
          <>
            <div>
              <h2 className="font-heading text-lg font-semibold">{preview.doctorName}</h2>
              <p className="text-xs text-muted-foreground">
                {preview.branchName} · {preview.shiftLabel}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">Hourly rate: {formatMoney(preview.hourlyRate, preview.currencyCode)}/hr</p>
            <div className="flex flex-col gap-1 rounded-lg border bg-muted/30 p-3">
              {preview.lines.map((l, i) => {
                // An "info" line (e.g. "Late 5 min (within grace)") has no amount of
                // its own — showing it as a note rather than a row with a dangling
                // placeholder keeps every money row's amount reliably aligned.
                if (l.kind === "info") {
                  return (
                    <p key={i} className="pl-0.5 text-xs text-muted-foreground">
                      {l.label}
                    </p>
                  );
                }
                // The TDS line, when present, is always last — break it out onto
                // its own "Gross" subtotal first so it's clearly a deduction from
                // the shift's gross pay rather than another item in the same list.
                const isTds = l.label.startsWith("TDS");
                return (
                  <div key={i}>
                    {isTds && (
                      <div className="mb-1 flex items-baseline justify-between gap-3 border-t pt-1 text-sm">
                        <span className="text-muted-foreground">Gross</span>
                        <span className="shrink-0 tabular-nums">{formatMoney(preview.grossTotal, preview.currencyCode)}</span>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">{l.label}</span>
                      <span
                        className={cn(
                          "shrink-0 tabular-nums",
                          l.kind === "deduction" ? "text-destructive" : l.kind === "addition" ? "text-emerald-600" : "",
                        )}
                      >
                        {`${l.amount < 0 ? "− " : l.kind === "addition" ? "+ " : ""}${formatMoney(Math.abs(l.amount), preview.currencyCode)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t pt-2 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatMoney(preview.total, preview.currencyCode)}</span>
            </div>
            <p className="text-xs text-muted-foreground">{preview.note}</p>
            <div className="flex justify-end">
              <Button type="button" size="sm" onClick={close}>
                Done
              </Button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
