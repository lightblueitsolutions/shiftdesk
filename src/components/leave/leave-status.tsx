import { Badge } from "@/components/ui/page-header";
import type { LeaveStatus } from "@/lib/leave/data";

const TONE: Record<LeaveStatus, "neutral" | "positive" | "warning" | "danger"> = {
  pending: "warning",
  approved: "positive",
  rejected: "danger",
  withdrawn: "neutral",
  expired: "neutral",
};

export const STATUS_LABEL: Record<LeaveStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  return <Badge tone={TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

/** "12 Nov – 14 Nov" for a run, otherwise the dates listed. */
export function leaveDates(dates: string[]): string {
  const f = (d: string) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  if (dates.length === 0) return "—";
  if (dates.length === 1) return f(dates[0]);
  const contiguous = dates.every((d, i) => i === 0 || Date.parse(d) - Date.parse(dates[i - 1]) === 86_400_000);
  return contiguous ? `${f(dates[0])} – ${f(dates[dates.length - 1])}` : dates.map(f).join(", ");
}
