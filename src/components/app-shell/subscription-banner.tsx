import { subscriptionNotice, type SubscriptionStatus } from "@/lib/subscription";
import { cn } from "@/lib/utils";

/** Persistent notice for a subscription in grace, suspended or cancelled (BUG-20). */
export function SubscriptionBanner({ status, graceUntil }: { status: SubscriptionStatus; graceUntil: string | null }) {
  const notice = subscriptionNotice(status, graceUntil);
  if (!notice) return null;
  return (
    <div
      role="status"
      className={cn(
        "mb-5 rounded-lg border px-4 py-3 text-sm font-medium",
        notice.tone === "warning" && "border-[var(--amber)]/30 bg-[var(--amber-bg)] text-[var(--amber)]",
        notice.tone === "danger" && "border-[var(--red)]/30 bg-[var(--red-bg)] text-[var(--red)]",
      )}
    >
      {notice.text}
    </div>
  );
}
