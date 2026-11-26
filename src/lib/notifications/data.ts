import "server-only";

import { createClient } from "@/lib/supabase/server";

export type NotificationTone = "positive" | "info" | "warning" | "danger" | "neutral";

export type NotificationItem = {
  key: string;
  at: string;
  kind: "Leave" | "Regularisation" | "Swap" | "Open shift";
  tone: NotificationTone;
  /** One short line, already worded for a person to read. */
  text: string;
  href: string;
};

type Named = { full_name: string } | null;

const WINDOW_DAYS = 7;
const LIMIT = 6;

const doctor = (n: Named) => n?.full_name ?? "A doctor";
// The decider's name comes from the approver_name computed field, which a
// doctor can read even though users RLS hides the approver's row (B-17).
const by = (name: string | null) => (name ? `by ${name}` : "by a manager");

/**
 * The dashboard's information feed: the latest state of every leave,
 * regularisation, swap and open-shift request touched in the last week,
 * newest first. Row-level security already narrows each table to what this
 * login may read, so a doctor sees their own requests and an HR assistant
 * sees the whole branch — the feed needs no role logic of its own.
 */
export async function recentNotifications(): Promise<NotificationItem[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();

  const [leave, reg, swaps, offers] = await Promise.all([
    supabase
      .from("leave_requests")
      .select("id, status, auto_approved, days_count, updated_at, doctors(full_name), leave_types(name), approver_name")
      .gte("updated_at", since)
      .order("updated_at", { ascending: false })
      .limit(LIMIT),
    supabase
      .from("regularisation_requests")
      .select("id, status, updated_at, doctors(full_name), approver_name")
      .gte("updated_at", since)
      .order("updated_at", { ascending: false })
      .limit(LIMIT),
    supabase
      .from("shift_swap_requests")
      .select(
        "id, status, approver_user_id, updated_at, requester_name, counterparty_name, approver_name",
      )
      .gte("updated_at", since)
      .order("updated_at", { ascending: false })
      .limit(LIMIT),
    supabase
      .from("shift_offers")
      .select("id, status, updated_at, shifts(shift_date), approver_name")
      .gte("updated_at", since)
      .order("updated_at", { ascending: false })
      .limit(LIMIT),
  ]);

  const items: NotificationItem[] = [];

  type LeaveRaw = { id: string; status: string; auto_approved: boolean; days_count: number; updated_at: string; doctors: Named; leave_types: { name: string } | null; approver_name: string | null };
  for (const r of (leave.data ?? []) as unknown as LeaveRaw[]) {
    const what = `${r.leave_types?.name ?? "Leave"} (${r.days_count} day${r.days_count === 1 ? "" : "s"})`;
    const base = { key: `leave-${r.id}`, at: r.updated_at, kind: "Leave" as const, href: "/app/leave" };
    if (r.status === "approved") {
      items.push({ ...base, tone: "positive", text: r.auto_approved ? `${doctor(r.doctors)}’s ${what} was auto-approved` : `${doctor(r.doctors)}’s ${what} was approved ${by(r.approver_name)}` });
    } else if (r.status === "rejected") {
      items.push({ ...base, tone: "danger", text: `${doctor(r.doctors)}’s ${what} was rejected ${by(r.approver_name)}` });
    } else if (r.status === "pending") {
      items.push({ ...base, tone: "warning", text: `${doctor(r.doctors)} applied for ${what}` });
    } else {
      items.push({ ...base, tone: "neutral", text: `${doctor(r.doctors)}’s ${what} was ${r.status}` });
    }
  }

  type RegRaw = { id: string; status: string; updated_at: string; doctors: Named; approver_name: string | null };
  for (const r of (reg.data ?? []) as unknown as RegRaw[]) {
    const base = { key: `reg-${r.id}`, at: r.updated_at, kind: "Regularisation" as const, href: "/app/regularisation" };
    if (r.status === "approved") items.push({ ...base, tone: "positive", text: `${doctor(r.doctors)}’s time correction was approved ${by(r.approver_name)}` });
    else if (r.status === "rejected") items.push({ ...base, tone: "danger", text: `${doctor(r.doctors)}’s time correction was rejected ${by(r.approver_name)}` });
    else if (r.status === "pending") items.push({ ...base, tone: "warning", text: `${doctor(r.doctors)} submitted a time correction` });
    else items.push({ ...base, tone: "neutral", text: `${doctor(r.doctors)}’s time correction was ${r.status}` });
  }

  type SwapRaw = { id: string; status: string; approver_user_id: string | null; updated_at: string; requester_name: string | null; counterparty_name: string | null; approver_name: string | null };
  for (const r of (swaps.data ?? []) as unknown as SwapRaw[]) {
    const pair = `${(r.requester_name ?? "A doctor")} and ${(r.counterparty_name ?? "A doctor")}`;
    const base = { key: `swap-${r.id}`, at: r.updated_at, kind: "Swap" as const, href: "/app/requests?view=swaps" };
    if (r.status === "approved") {
      // No approver on an approved swap means the entity lets doctors swap
      // between themselves without a manager signing it off.
      items.push({ ...base, tone: "positive", text: r.approver_user_id ? `Swap between ${pair} was approved ${by(r.approver_name)}` : `${pair} swapped shifts between themselves` });
    } else if (r.status === "pending_counterparty") {
      items.push({ ...base, tone: "warning", text: `${(r.requester_name ?? "A doctor")} asked ${(r.counterparty_name ?? "A doctor")} to swap a shift` });
    } else if (r.status === "pending_approver") {
      items.push({ ...base, tone: "warning", text: `${(r.counterparty_name ?? "A doctor")} accepted ${(r.requester_name ?? "A doctor")}’s swap; awaiting a manager` });
    } else if (r.status === "rejected") {
      items.push({ ...base, tone: "danger", text: `Swap between ${pair} was declined` });
    } else {
      items.push({ ...base, tone: "neutral", text: `Swap between ${pair} ${r.status}` });
    }
  }

  type OfferRaw = { id: string; status: string; updated_at: string; shifts: { shift_date: string } | null; approver_name: string | null };
  for (const r of (offers.data ?? []) as unknown as OfferRaw[]) {
    const day = r.shifts?.shift_date ? ` for ${r.shifts.shift_date}` : "";
    const base = { key: `offer-${r.id}`, at: r.updated_at, kind: "Open shift" as const, href: "/app/requests?view=offers" };
    if (r.status === "confirmed") items.push({ ...base, tone: "positive", text: `Open shift${day} was confirmed ${by(r.approver_name)}` });
    else if (r.status === "claimed") items.push({ ...base, tone: "warning", text: `Open shift${day} was claimed; awaiting a manager` });
    else if (r.status === "open") items.push({ ...base, tone: "info", text: `A shift${day} was posted as an open shift` });
    else items.push({ ...base, tone: "neutral", text: `Open shift${day} ${r.status}` });
  }

  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, LIMIT);
}

/** Active doctors, for the "send to" picker on the test-notification form. */
export async function listDoctorChoices(): Promise<{ id: string; fullName: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("doctors").select("id, full_name").eq("is_active", true).order("full_name");
  return (data ?? []).map((d) => ({ id: d.id, fullName: d.full_name }));
}
