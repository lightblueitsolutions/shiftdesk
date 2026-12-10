"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";

import { removeShiftAction } from "@/lib/schedule/actions";
import { cn } from "@/lib/utils";

/**
 * A small "remove this shift" control, shared by the week board's chips, the
 * old doctor-row table's chips, and the day-detail dialog's list — every
 * place a single working shift is shown with `schedule.manage`. Deleting a
 * draft is instant; `removeShiftAction` itself decides whether a published
 * shift may go at all (Settings > Organisation) and reports back if not.
 */
export function ShiftRemoveButton({
  shiftId,
  label,
  variant = "overlay",
}: {
  shiftId: string;
  label: string;
  variant?: "overlay" | "inline";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await removeShiftAction(shiftId);
    setBusy(false);
    if (result.ok) router.refresh();
    else setError(result.error);
  }

  return (
    <span className={variant === "overlay" ? "absolute right-0.5 top-0.5" : "inline-flex"}>
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        aria-label={label}
        title={label}
        className={cn(
          "flex items-center justify-center rounded-full text-muted-foreground transition hover:bg-destructive hover:text-destructive-foreground disabled:opacity-50",
          variant === "overlay" ? "size-5 bg-card/90 opacity-80 shadow-sm group-hover:opacity-100" : "size-7 border bg-card",
        )}
      >
        <X className="size-3.5" />
      </button>
      {error ? (
        <span role="alert" className="absolute left-0 top-full z-10 mt-1 w-48 rounded-md border bg-card px-2 py-1 text-[11px] leading-snug text-destructive shadow-md">
          {error}
        </span>
      ) : null}
    </span>
  );
}
