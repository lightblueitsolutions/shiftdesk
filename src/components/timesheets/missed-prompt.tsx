import Link from "next/link";

import { Badge } from "@/components/ui/page-header";
import { cn } from "@/lib/utils";

/**
 * Shown to a doctor in place of the check-in control once a shift has ended
 * with no check-in (Demo audit B-06): the shift is missed and unpaid until
 * it is regularised, so the next step is that, not "check in at the counter".
 */
export function MissedShiftPrompt({
  shiftId,
  pending,
  tone = "default",
}: {
  shiftId: string;
  /** A regularisation for this shift is already waiting on a decision. */
  pending: boolean;
  tone?: "default" | "light";
}) {
  if (pending) return <Badge tone="warning">Regularisation pending</Badge>;
  return (
    <div className="flex flex-col items-center gap-2 sm:items-end">
      <Badge tone="danger">Missed: not checked in</Badge>
      <Link
        href={`/app/regularisation/new?shift=${shiftId}`}
        className={cn(
          "text-sm font-medium underline-offset-4 hover:underline",
          tone === "light" ? "text-primary-foreground" : "text-primary",
        )}
      >
        Regularise this shift
      </Link>
    </div>
  );
}
