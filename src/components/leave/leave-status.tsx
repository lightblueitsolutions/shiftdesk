import { Badge } from "@/components/ui/page-header";
import { formatDay } from "@/lib/dates";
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

/** "12/11/2026 – 14/11/2026" for a run, otherwise the dates listed. */
export function leaveDates(dates: string[]): string {
  const f = formatDay;
  if (dates.length === 0) return "—";
  if (dates.length === 1) return f(dates[0]);
  const contiguous = dates.every((d, i) => i === 0 || Date.parse(d) - Date.parse(dates[i - 1]) === 86_400_000);
  return contiguous ? `${f(dates[0])} – ${f(dates[dates.length - 1])}` : dates.map(f).join(", ");
}
