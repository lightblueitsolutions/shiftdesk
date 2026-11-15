import { Badge } from "@/components/ui/page-header";
import type { OfferStatus, ShiftRef, SwapStatus } from "@/lib/requests/data";

export function shiftLabel(s: ShiftRef, withDoctor = true): string {
  const day = new Date(`${s.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  return `${withDoctor ? `${s.doctorName} · ` : ""}${day} · ${s.start}–${s.end} · ${s.branchName}`;
}

const SWAP: Record<SwapStatus, [string, "neutral" | "positive" | "warning" | "danger"]> = {
  pending_counterparty: ["Waiting for doctor", "warning"],
  pending_approver: ["Waiting for approver", "warning"],
  approved: ["Approved", "positive"],
  rejected: ["Rejected", "danger"],
  withdrawn: ["Withdrawn", "neutral"],
  expired: ["Expired", "neutral"],
};

export function SwapBadge({ status }: { status: SwapStatus }) {
  const [label, tone] = SWAP[status];
  return <Badge tone={tone}>{label}</Badge>;
}

const OFFER: Record<OfferStatus, [string, "neutral" | "positive" | "warning" | "danger"]> = {
  open: ["Open", "warning"],
  claimed: ["Claimed · to confirm", "warning"],
  confirmed: ["Confirmed", "positive"],
  withdrawn: ["Withdrawn", "neutral"],
  expired: ["Expired", "neutral"],
};

export function OfferBadge({ status }: { status: OfferStatus }) {
  const [label, tone] = OFFER[status];
  return <Badge tone={tone}>{label}</Badge>;
}

export function Notice({ text }: { text: unknown }) {
  return typeof text === "string" ? (
    <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
      {text}
    </p>
  ) : null;
}
