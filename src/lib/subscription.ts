import { SUPPORT_EMAIL } from "@/lib/brand";
import { formatDay } from "@/lib/dates";

export type SubscriptionStatus = "active" | "grace" | "suspended" | "cancelled";

/**
 * BUG-20: a suspended or cancelled clinic is read-only. People can still
 * view, export and clock in or out; every other change is refused by the
 * database (app.guard_entity_writable).
 */
export function isReadOnly(status: SubscriptionStatus): boolean {
  return status === "suspended" || status === "cancelled";
}

/** The banner shown across the app for a subscription that is not in good standing, or null. */
export function subscriptionNotice(
  status: SubscriptionStatus,
  graceUntil: string | null,
): { tone: "warning" | "danger"; text: string } | null {
  if (status === "grace") {
    const until = graceUntil ? ` until ${formatDay(graceUntil)}` : "";
    return {
      tone: "warning",
      text: `Your ShiftDesk payment is overdue. Everything keeps working${until}; after that the account becomes read-only. Contact ${SUPPORT_EMAIL} to renew.`,
    };
  }
  if (isReadOnly(status)) {
    return {
      tone: "danger",
      text: `Your ShiftDesk subscription is ${status}. You can still view records, export them, and clock in or out, but changes are paused until it is renewed. Contact ${SUPPORT_EMAIL}.`,
    };
  }
  return null;
}
