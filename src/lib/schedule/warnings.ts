import "server-only";

import { addDays, formatDay, shiftMinutes } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** More than this many rostered hours in one day gets flagged (Demo audit B-12). */
export const LONG_DAY_MINUTES = 12 * 60;

export type RosterWarning = { key: string; date: string; text: string };

const hours = (m: number) => (m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`);

/**
 * What a scheduler should look at before publishing a week (Demo audit B-11,
 * B-12): a doctor rostered over 12 h in a day (back-to-back shifts, at any
 * branch), a working shift on a day the doctor has leave pending, and an
 * on-call doctor rostered outside their availability. Warnings, not blocks:
 * a double shift is sometimes the plan. Approved leave is already blocked
 * by the database.
 */
export async function weekWarnings(days: string[], doctorIds: string[]): Promise<RosterWarning[]> {
  if (!days.length || !doctorIds.length) return [];
  const supabase = await createClient();
  const from = days[0];
  const to = days[days.length - 1];
  const [{ data: shifts }, { data: pending }, { data: doctors }] = await Promise.all([
    supabase
      .from("shifts")
      .select("doctor_id, shift_date, start_time, end_time")
      .eq("day_type", "working")
      .in("doctor_id", doctorIds)
      .gte("shift_date", from)
      .lte("shift_date", to)
      .limit(2000),
    supabase
      .from("leave_request_dates")
      .select("doctor_id, leave_date, leave_requests!inner(status)")
      .eq("leave_requests.status", "pending")
      .in("doctor_id", doctorIds)
      .gte("leave_date", from)
      .lte("leave_date", to)
      .limit(500),
    supabase
      .from("doctors")
      .select("id, full_name, category_code, availability, available_till")
      .in("id", doctorIds),
  ]);

  const doc = new Map((doctors ?? []).map((d) => [d.id, d]));
  const name = (id: string) => doc.get(id)?.full_name ?? "A doctor";
  const out: RosterWarning[] = [];

  // Long days, summed per doctor per date across branches.
  const perDay = new Map<string, number>();
  for (const s of shifts ?? []) {
    if (!s.start_time || !s.end_time) continue;
    const k = `${s.doctor_id}|${s.shift_date}`;
    perDay.set(k, (perDay.get(k) ?? 0) + shiftMinutes(s.start_time, s.end_time));
  }
  for (const [k, m] of perDay) {
    if (m <= LONG_DAY_MINUTES) continue;
    const [id, date] = k.split("|");
    out.push({ key: `long-${k}`, date, text: `${name(id)} is rostered ${hours(m)} on ${formatDay(date)}.` });
  }

  // Working shift on a day with leave waiting for a decision.
  const working = new Set((shifts ?? []).map((s) => `${s.doctor_id}|${s.shift_date}`));
  for (const p of pending ?? []) {
    const k = `${p.doctor_id}|${p.leave_date}`;
    if (!working.has(k)) continue;
    out.push({ key: `leave-${k}`, date: p.leave_date, text: `${name(p.doctor_id)} has leave pending on ${formatDay(p.leave_date)} but is rostered.` });
  }

  // On-call doctors outside their availability (same 14:00 morning/evening
  // split the dashboard uses).
  for (const s of shifts ?? []) {
    const d = doc.get(s.doctor_id);
    if (!d || d.category_code !== "on_call" || !s.start_time) continue;
    const k = `oncall-${s.doctor_id}|${s.shift_date}`;
    if (out.some((w) => w.key === k)) continue;
    const window = s.start_time < "14:00" ? "morning" : "evening";
    let why: string | null = null;
    if (!d.availability) why = "has no availability set";
    else if (d.available_till && d.available_till < s.shift_date) why = `is only available till ${formatDay(d.available_till)}`;
    else if (d.availability !== "both" && d.availability !== window) why = `is available ${d.availability}s only`;
    if (why) out.push({ key: k, date: s.shift_date, text: `${d.full_name} (on-call) ${why}, but is rostered on ${formatDay(s.shift_date)}.` });
  }

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.text.localeCompare(b.text));
}

/** Leave days in the week before `monday` that "Copy last week" leaves empty. */
export async function sourceWeekLeaveDays(monday: string, branchId: string | null): Promise<number> {
  const supabase = await createClient();
  let q = supabase
    .from("shifts")
    .select("id", { count: "exact", head: true })
    .eq("day_type", "leave")
    .gte("shift_date", addDays(monday, -7))
    .lte("shift_date", addDays(monday, -1));
  if (branchId) q = q.or(`branch_id.eq.${branchId},branch_id.is.null`);
  const { count } = await q;
  return count ?? 0;
}
