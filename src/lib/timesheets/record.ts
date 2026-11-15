import "server-only";

import type { CurrentUser } from "@/lib/auth/session";
import { addDays, zonedInstant } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

import { computeAttendance } from "./engine";

/** Effective times equal to the submitted ones; overtime is whatever runs past the scheduled end. */
function asSubmitted(scheduledIn: Date, scheduledOut: Date, actualIn: Date, actualOut: Date) {
  const minutes = (a: Date, b: Date) => Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
  const total = minutes(actualIn, actualOut);
  const ot = Math.min(total, minutes(scheduledOut, actualOut));
  return {
    effectiveIn: actualIn,
    effectiveOut: actualOut,
    lateMinutes: minutes(scheduledIn, actualIn),
    lateTreatment: "not_late" as const,
    regularMinutes: total - ot,
    otMinutes: ot,
  };
}

/**
 * Recomputes and stores one shift's attendance from its actual times.
 *
 * The waiver decision is made here, against the doctor's monthly quota: a
 * record that already used a waiver keeps it, so editing a time never spends
 * a second one.
 */
export async function record(
  user: CurrentUser,
  shiftId: string,
  times: {
    actualIn: Date | null;
    actualOut: Date | null;
    status?: "present" | "missed" | "scheduled" | "regularised";
    /** Who captured it: the doctor's own device, or the branch counter. */
    mode?: "self" | "counter";
    /** Device position, kept on the record (spec §8 GPS tagging). */
    position?: { latitude: number; longitude: number; accuracy: number | null; locationId: string | null; within: boolean } | null;
    /** Device position at check-out. */
    outPosition?: { latitude: number; longitude: number; accuracy: number | null } | null;
    /**
     * Spec §8: an approved regularisation is paid on the doctor's submitted
     * times, so the round-off bands and the waiver quota do not apply.
     */
    payAsSubmitted?: boolean;
  },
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

  const computed = computeAttendance({
    scheduledIn,
    scheduledOut,
    actualIn: times.actualIn,
    actualOut: times.actualOut,
    waiverAvailable: existing?.late_treatment === "waived" || (waivedElsewhere ?? 0) < quota,
  });
  const c = times.payAsSubmitted && times.actualIn && times.actualOut
    ? asSubmitted(scheduledIn, scheduledOut, times.actualIn, times.actualOut)
    : computed;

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
    checkin_mode_used: times.mode ?? ("counter" as const),
    ...(times.position
      ? {
          in_latitude: times.position.latitude,
          in_longitude: times.position.longitude,
          in_accuracy_metres: times.position.accuracy,
          in_checkin_location_id: times.position.locationId,
          in_within_geofence: times.position.within,
        }
      : {}),
    ...(times.outPosition
      ? {
          out_latitude: times.outPosition.latitude,
          out_longitude: times.outPosition.longitude,
          out_accuracy_metres: times.outPosition.accuracy,
        }
      : {}),
    recorded_by_user_id: user.userId,
    status: times.status ?? (times.actualIn ? "present" : "scheduled"),
  };

  const { error } = await supabase.from("attendance_records").upsert(row, { onConflict: "shift_id" });
  return error ? error.message : null;
}

