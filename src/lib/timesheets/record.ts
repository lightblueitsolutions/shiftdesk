import "server-only";

import type { CurrentUser } from "@/lib/auth/session";
import { resolveRules } from "@/lib/attendance-rules";
import { addDays, zonedInstant } from "@/lib/dates";
import { notifyLateCheckinAlert } from "@/lib/email/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import { computeAttendance } from "./engine";
import { isNewLateCheckIn } from "./late-alert";

/**
 * Recomputes and stores one shift's attendance from its actual times.
 *
 * The waiver decision is made here, against the doctor's monthly quota: a
 * record that already used a waiver keeps it, so editing a time never spends
 * a second one.
 *
 * A doctor's own check-in (mode "self") is written with the service role:
 * doctors have no direct write access to attendance, because the minutes on
 * the row are computed here and a browser could otherwise send its own. The
 * caller must already have checked that the shift is the doctor's own; every
 * query below is still pinned to the caller's entity.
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
    /** True for a typed ("Enter time") entry rather than a live "now" tap. */
    backdated?: boolean;
    /** Why a typed entry was made or changed. Kept only as the latest value — its history lives in audit_logs. */
    reason?: string | null;
    /**
     * A recompute the server starts itself — e.g. a scheduler changed a
     * worked shift's times (BUG-05). Written with the service role, because
     * the person who edited the roster need not hold timesheet rights; the
     * caller must already have authorised the change that triggered it.
     */
    system?: boolean;
  },
): Promise<string | null> {
  const supabase = times.mode === "self" || times.system ? createAdminClient() : await createClient();
  const { data: shift } = await supabase
    .from("shifts")
    .select(
      "id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, doctors(late_waiver_quota, full_name, category_code, rounding_rules), branches(rounding_rules)",
    )
    .eq("id", shiftId)
    .eq("entity_id", user.entity.id)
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
  const [{ data: existing }, { count: waivedElsewhere }, { data: entity }] = await Promise.all([
    supabase
      .from("attendance_records")
      .select("id, late_treatment, actual_in_at")
      .eq("shift_id", shiftId)
      .eq("entity_id", user.entity.id)
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select("id", { count: "exact", head: true })
      .eq("doctor_id", shift.doctor_id)
      .eq("entity_id", user.entity.id)
      .eq("late_treatment", "waived")
      .neq("shift_id", shiftId)
      .gte("work_date", monthStart)
      .lt("work_date", nextMonth.toISOString().slice(0, 10)),
    supabase.from("entities").select("rounding_rules").eq("id", user.entity.id).maybeSingle(),
  ]);
  const quota = shift.doctors?.late_waiver_quota ?? 0;
  // Permanent doctor's own rules, else the branch's, else the organisation's.
  const rules = resolveRules({
    entity: entity?.rounding_rules,
    branch: shift.branches?.rounding_rules,
    doctor: shift.doctors?.rounding_rules,
    category: shift.doctors?.category_code,
  });

  // An approved regularisation arrives here as ordinary actual times, so the
  // round-off bands and the waiver quota apply to it like any other shift.
  const c = computeAttendance({
    scheduledIn,
    scheduledOut,
    actualIn: times.actualIn,
    actualOut: times.actualOut,
    waiverAvailable: existing?.late_treatment === "waived" || (waivedElsewhere ?? 0) < quota,
    rules,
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
    // Real times replace an auto checkout's placeholder (B-04).
    auto_checked_out: false,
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
    backdated: times.backdated ?? false,
    change_reason: times.reason?.trim() || null,
  };

  const { error } = await supabase.from("attendance_records").upsert(row, { onConflict: "shift_id" });

  if (!error && isNewLateCheckIn({ previousActualIn: existing?.actual_in_at, newActualIn: times.actualIn, lateMinutes: c.lateMinutes })) {
    await notifyLateCheckinAlert({
      entityId: user.entity.id,
      branchId: shift.branch_id,
      doctorId: shift.doctor_id,
      shiftId,
      workDate: shift.shift_date,
      lateMinutes: c.lateMinutes ?? 0,
    });
  }

  return error ? error.message : null;
}

