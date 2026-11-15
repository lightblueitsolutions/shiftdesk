"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { addDays, zonedInstant } from "@/lib/dates";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

import { computeAttendance } from "./engine";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function requireManager(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "timesheets.manage")) redirect("/app/timesheets");
  return user;
}

function backTo(formData: FormData, notice: string): string {
  const raw = String(formData.get("returnTo") ?? "");
  const base = raw.startsWith("/app/timesheets") && !raw.startsWith("//") ? raw : "/app/timesheets";
  const url = new URL(base, "http://x");
  url.searchParams.set("notice", notice);
  return url.pathname + url.search;
}

/**
 * Recomputes and stores one shift's attendance from its actual times.
 *
 * The waiver decision is made here, against the doctor's monthly quota: a
 * record that already used a waiver keeps it, so editing a time never spends
 * a second one.
 */
async function record(
  user: CurrentUser,
  shiftId: string,
  times: { actualIn: Date | null; actualOut: Date | null; status?: "present" | "missed" | "scheduled" },
): Promise<string | null> {
  const supabase = await createClient();
  const { data: shift } = await supabase
    .from("shifts")
    .select("id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, doctors(late_waiver_quota, full_name)")
    .eq("id", shiftId)
    .maybeSingle();
  if (!shift || shift.day_type !== "working" || !shift.start_time || !shift.end_time || !shift.branch_id) {
    return "That shift no longer exists.";
  }

  const tz = user.entity.timezone;
  const scheduledIn = zonedInstant(shift.shift_date, shift.start_time, tz);
  let scheduledOut = zonedInstant(shift.shift_date, shift.end_time, tz);
  if (scheduledOut <= scheduledIn) scheduledOut = zonedInstant(addDays(shift.shift_date, 1), shift.end_time, tz);

  const monthStart = `${shift.shift_date.slice(0, 7)}-01`;
  const nextMonth = new Date(`${monthStart}T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const [{ data: existing }, { count: waivedElsewhere }] = await Promise.all([
    supabase.from("attendance_records").select("id, late_treatment").eq("shift_id", shiftId).maybeSingle(),
    supabase
      .from("attendance_records")
      .select("id", { count: "exact", head: true })
      .eq("doctor_id", shift.doctor_id)
      .eq("late_treatment", "waived")
      .neq("shift_id", shiftId)
      .gte("work_date", monthStart)
      .lt("work_date", nextMonth.toISOString().slice(0, 10)),
  ]);
  const quota = shift.doctors?.late_waiver_quota ?? 0;

  const c = computeAttendance({
    scheduledIn,
    scheduledOut,
    actualIn: times.actualIn,
    actualOut: times.actualOut,
    waiverAvailable: existing?.late_treatment === "waived" || (waivedElsewhere ?? 0) < quota,
  });

  const row = {
    shift_id: shiftId,
    // The stamp trigger overwrites these from the shift; sent to satisfy the types.
    entity_id: user.entity.id,
    doctor_id: shift.doctor_id,
    branch_id: shift.branch_id,
    work_date: shift.shift_date,
    scheduled_in_at: scheduledIn.toISOString(),
    scheduled_out_at: scheduledOut.toISOString(),
    actual_in_at: times.actualIn?.toISOString() ?? null,
    actual_out_at: times.actualOut?.toISOString() ?? null,
    effective_in_at: c.effectiveIn?.toISOString() ?? null,
    effective_out_at: c.effectiveOut?.toISOString() ?? null,
    late_minutes: c.lateMinutes,
    late_treatment: c.lateTreatment,
    regular_minutes: c.regularMinutes,
    ot_minutes: c.otMinutes,
    checkin_mode_used: "counter" as const,
    recorded_by_user_id: user.userId,
    status: times.status ?? (times.actualIn ? "present" : "scheduled"),
  };

  const { error } = await supabase.from("attendance_records").upsert(row, { onConflict: "shift_id" });
  return error ? error.message : null;
}

/** "HH:MM" on the shift's date, or now when blank. A time before `after` rolls to the next day. */
function readTime(raw: FormDataEntryValue | null, date: string, tz: string, after?: Date | null): Date | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (!TIME.test(value)) return "invalid";
  let at = zonedInstant(date, value, tz);
  if (after && at < after) at = zonedInstant(addDays(date, 1), value, tz);
  return at;
}

export async function checkInAction(shiftId: string, formData: FormData) {
  const user = await requireManager();
  const error = await record(user, shiftId, { actualIn: new Date(), actualOut: null });
  revalidatePath("/app/timesheets", "layout");
  redirect(backTo(formData, error ? `Could not check in: ${error}` : "Checked in."));
}

export async function checkOutAction(shiftId: string, formData: FormData) {
  const user = await requireManager();
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("attendance_records")
    .select("actual_in_at")
    .eq("shift_id", shiftId)
    .maybeSingle();
  if (!existing?.actual_in_at) redirect(backTo(formData, "Check the doctor in first."));
  const error = await record(user, shiftId, { actualIn: new Date(existing.actual_in_at), actualOut: new Date() });
  revalidatePath("/app/timesheets", "layout");
  redirect(backTo(formData, error ? `Could not check out: ${error}` : "Checked out."));
}

/** HR's manual correction of either time, or marking the shift missed. */
export async function correctAttendanceAction(
  shiftId: string,
  date: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await requireManager();
  const tz = user.entity.timezone;

  if (formData.get("intent") === "missed") {
    const error = await record(user, shiftId, { actualIn: null, actualOut: null, status: "missed" });
    if (error) return { ok: false, error: `Could not save: ${error}` };
  } else {
    const actualIn = readTime(formData.get("actualIn"), date, tz);
    const actualOut = readTime(formData.get("actualOut"), date, tz, actualIn instanceof Date ? actualIn : null);
    const fields: Record<string, string> = {};
    if (actualIn === "invalid") fields.actualIn = "Enter a time.";
    if (actualOut === "invalid") fields.actualOut = "Enter a time.";
    if (actualOut && actualOut !== "invalid" && !actualIn) fields.actualIn = "A check-out needs a check-in.";
    if (Object.keys(fields).length) {
      return {
        ok: false,
        error: "Check the highlighted times.",
        fields,
        values: { actualIn: String(formData.get("actualIn") ?? ""), actualOut: String(formData.get("actualOut") ?? "") },
      };
    }
    const error = await record(user, shiftId, {
      actualIn: actualIn as Date | null,
      actualOut: actualOut as Date | null,
    });
    if (error) return { ok: false, error: `Could not save: ${error}` };
  }

  revalidatePath("/app/timesheets", "layout");
  redirect(backTo(formData, "Attendance updated."));
}
