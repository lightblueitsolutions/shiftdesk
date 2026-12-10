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
            <dl className="flex flex-col gap-1.5 text-sm">
              {preview.lines.map((l, i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">{l.label}</dt>
                  <dd
                    className={cn(
                      "shrink-0 tabular-nums",
                      l.kind === "deduction" ? "text-destructive" : l.kind === "addition" ? "text-emerald-600" : "",
                    )}
                  >
                    {l.kind === "info" ? "—" : `${l.amount < 0 ? "− " : ""}${formatMoney(Math.abs(l.amount), preview.currencyCode)}`}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="flex items-center justify-between border-t pt-2 text-base font-semibold">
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
