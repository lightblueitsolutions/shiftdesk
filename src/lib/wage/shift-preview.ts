import "server-only";

import { can, type CurrentUser } from "@/lib/auth/session";
import { formatInstantDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

import { hours } from "./format";

export type ShiftPayLine = { label: string; amount: number; kind: "base" | "addition" | "deduction" | "info" };

export type ShiftPayPreview =
  | { ok: false; reason: string }
  | {
      ok: true;
      doctorName: string;
      branchName: string;
      shiftLabel: string;
      hourlyRate: number;
      currencyCode: string;
      lines: ShiftPayLine[];
      total: number;
      note: string;
    };

function minutesBetween(a: string | null, b: string | null): number {
  if (!a || !b) return 0;
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000);
}

/**
 * One on-call doctor's pay for one shift, for the pop-up Ibrahim asked for
 * (10 Dec 2026) right after a counter check-in/check-out is saved.
 *
 * This reads the exact regular_minutes/ot_minutes/late_treatment columns
 * src/lib/timesheets/record.ts already computed and stored on the
 * attendance record, and applies calculate_wage_period's own formula
 * (supabase/migrations/20261115140000_wage_calculation.sql):
 *   (regular_minutes + ot_minutes) * hourly_rate / 60
 * to the one shift instead of a month. There is no second formula here, so
 * the pop-up can never disagree with what payroll later computes.
 *
 * Gross only: TDS is a monthly figure applied when that period's payroll is
 * generated (and on-call TDS treatment is itself being revisited in PR #94),
 * so this never attempts a per-shift TDS figure.
 *
 * Returns null when the pop-up has nothing to say at all (the actor lacks
 * the permission, or the doctor isn't on-call) — the caller should show
 * nothing rather than an empty dialog. Returns `{ ok: false, reason }` when
 * the actor may see the pop-up but an amount can't be shown yet, so a wrong
 * number is never displayed.
 */
export async function getShiftPayPreview(user: CurrentUser, shiftId: string): Promise<ShiftPayPreview | null> {
  if (!can(user, "wage.view_shift_pay") && !can(user, "wage.view") && !can(user, "wage.manage")) return null;

  const supabase = await createClient();
  const { data: a } = await supabase
    .from("attendance_records")
    .select(
      "doctor_id, branch_id, work_date, scheduled_in_at, scheduled_out_at, actual_in_at, actual_out_at, effective_in_at, regular_minutes, ot_minutes, late_minutes, late_treatment, doctors(full_name, category_code, wage_calc_enabled), branches(short_name)",
    )
    .eq("shift_id", shiftId)
    .eq("entity_id", user.entity.id)
    .maybeSingle();
  if (!a || !a.doctors) return null;
  if (a.doctors.category_code !== "on_call") return null;
  if (!a.actual_in_at) return { ok: false, reason: "No check-in recorded yet." };
  if (!a.doctors.wage_calc_enabled) {
    return { ok: false, reason: "Wage calculation is switched off for this doctor — nothing will be paid for this shift." };
  }
  if (!a.actual_out_at || a.regular_minutes === null || a.ot_minutes === null) {
    return { ok: false, reason: "Check-out hasn't been recorded yet — the amount will show once both times are logged." };
  }

  const { data: rate } = await supabase
    .from("doctor_branch_rates")
    .select("hourly_rate")
    .eq("doctor_id", a.doctor_id)
    .eq("branch_id", a.branch_id)
    .lte("effective_from", a.work_date)
    .or(`effective_to.is.null,effective_to.gte.${a.work_date}`)
    .order("effective_from", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!rate) {
    return {
      ok: false,
      reason: "No hourly rate is set for this doctor at this branch. Add one in the doctor's profile, then save the time again.",
    };
  }
  const hourlyRate = Number(rate.hourly_rate);
  const perMinute = hourlyRate / 60;
  const amount = (mins: number) => Math.round(mins * perMinute * 100) / 100;

  const scheduledMinutes = minutesBetween(a.scheduled_in_at, a.scheduled_out_at);
  const regularMinutes = a.regular_minutes;
  const otMinutes = a.ot_minutes;
  const lateMinutes = a.late_minutes ?? 0;
  const lateDeductionMinutes = a.late_treatment === "deducted" ? minutesBetween(a.scheduled_in_at, a.effective_in_at) : 0;
  const earlyOutDeductionMinutes = otMinutes > 0 ? 0 : Math.max(0, scheduledMinutes - lateDeductionMinutes - regularMinutes);

  const lines: ShiftPayLine[] = [
    { label: `Scheduled shift (${hours(scheduledMinutes)} hrs @ hourly rate)`, amount: amount(scheduledMinutes), kind: "base" },
  ];
  if (lateMinutes > 0) {
    if (a.late_treatment === "deducted") {
      lines.push({
        label: `Late by ${lateMinutes} min → ${lateDeductionMinutes} min deducted`,
        amount: -amount(lateDeductionMinutes),
        kind: "deduction",
      });
    } else if (a.late_treatment === "waived") {
      lines.push({ label: `Late by ${lateMinutes} min — waived, no deduction`, amount: 0, kind: "info" });
    } else {
      lines.push({ label: `Late by ${lateMinutes} min — within grace, no deduction`, amount: 0, kind: "info" });
    }
  }
  if (earlyOutDeductionMinutes > 0) {
    lines.push({
      label: `Checked out early → ${earlyOutDeductionMinutes} min deducted`,
      amount: -amount(earlyOutDeductionMinutes),
      kind: "deduction",
    });
  }
  if (otMinutes > 0) {
    lines.push({ label: `Checked out late → ${otMinutes} min overtime added`, amount: amount(otMinutes), kind: "addition" });
  }

  const total = Math.round((regularMinutes + otMinutes) * perMinute * 100) / 100;

  const tz = user.entity.timezone;
  const timeFmt = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const shiftLabel =
    a.scheduled_in_at && a.scheduled_out_at
      ? `${formatInstantDate(`${a.work_date}T00:00:00Z`, "UTC")}, ${timeFmt(a.scheduled_in_at)} – ${timeFmt(a.scheduled_out_at)}`
      : a.work_date;

  return {
    ok: true,
    doctorName: a.doctors.full_name,
    branchName: a.branches?.short_name ?? "—",
    shiftLabel,
    hourlyRate,
    currencyCode: user.entity.currencyCode,
    lines,
    total,
    note: "Gross pay for this shift, before TDS. TDS is applied when the month's payroll is generated — this figure may differ from the slip by a few paise due to rounding.",
  };
}
