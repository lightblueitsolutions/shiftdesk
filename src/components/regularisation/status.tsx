import { Badge } from "@/components/ui/page-header";
import type { RegStatus } from "@/lib/regularisation/data";

const LABEL: Record<RegStatus, { label: string; tone: "neutral" | "positive" | "warning" | "danger" }> = {
  pending: { label: "Pending", tone: "warning" },
  approved: { label: "Approved", tone: "positive" },
  rejected: { label: "Rejected", tone: "danger" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
  expired: { label: "Expired", tone: "neutral" },
};

export function RegStatusBadge({ status }: { status: RegStatus }) {
  return <Badge tone={LABEL[status].tone}>{LABEL[status].label}</Badge>;
}

/** "09:05" on the organisation's clock. */
export function clock(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}
