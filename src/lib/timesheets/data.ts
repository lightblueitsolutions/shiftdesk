import "server-only";

import { zonedInstant } from "@/lib/dates";
import { lateCut } from "@/lib/me/data";
import { DEFAULT_ROUNDING } from "@/lib/timesheets/engine";
import { createClient } from "@/lib/supabase/server";

export type AttendanceStatus = "scheduled" | "present" | "missed" | "regularised" | "on_leave" | "unpaid";

export type TimesheetRow = {
  shiftId: string;
  doctorId: string;
  doctorName: string;
  category: "permanent" | "on_call";
  branchId: string;
  branchName: string;
  date: string;
  start: string;
  end: string;
  published: boolean;
  record: {
    id: string;
    actualIn: string | null;
    actualOut: string | null;
    effectiveIn: string | null;
    effectiveOut: string | null;
    lateMinutes: number | null;
    lateTreatment: "not_late" | "within_grace" | "waived" | "deducted";
    /** Pay cut for lateness under whichever rounding rules applied. */
    lateCutMinutes: number;
    autoCheckedOut: boolean;
    regularMinutes: number | null;
    otMinutes: number | null;
    status: AttendanceStatus;
    backdated: boolean;
    changeReason: string | null;
  } | null;
};

const SHIFT_COLUMNS =
  "id, doctor_id, branch_id, shift_date, start_time, end_time, publish_status, doctors(full_name, category_code), branches(short_name), attendance_records(id, actual_in_at, actual_out_at, scheduled_in_at, effective_in_at, effective_out_at, late_minutes, late_treatment, regular_minutes, ot_minutes, status, auto_checked_out, backdated, change_reason)";

type ShiftRow = {
  id: string;
  doctor_id: string;
  branch_id: string | null;
  shift_date: string;
  start_time: string | null;
  end_time: string | null;
  publish_status: string;
  doctors: { full_name: string; category_code: string } | null;
  branches: { short_name: string } | null;
  attendance_records:
    | {
        id: string;
        actual_in_at: string | null;
        actual_out_at: string | null;
        scheduled_in_at: string | null;
        auto_checked_out: boolean;
        effective_in_at: string | null;
        effective_out_at: string | null;
        late_minutes: number | null;
        late_treatment: string;
        regular_minutes: number | null;
        ot_minutes: number | null;
        status: string;
        backdated: boolean;
        change_reason: string | null;
      }
    | { [k: string]: unknown }[]
    | null;
};

function toRow(s: ShiftRow): TimesheetRow {
  // One record per shift (unique key), which PostgREST returns as an object.
  const raw = Array.isArray(s.attendance_records) ? s.attendance_records[0] : s.attendance_records;
  const r = raw as Extract<ShiftRow["attendance_records"], { status: string }> | undefined | null;
  return {
    shiftId: s.id,
    doctorId: s.doctor_id,
    doctorName: s.doctors?.full_name ?? "—",
    category: (s.doctors?.category_code ?? "permanent") as TimesheetRow["category"],
    branchId: s.branch_id ?? "",
    branchName: s.branches?.short_name ?? "—",
    date: s.shift_date,
    start: (s.start_time ?? "").slice(0, 5),
    end: (s.end_time ?? "").slice(0, 5),
    published: s.publish_status === "published",
    record: r
      ? {
          id: r.id,
          actualIn: r.actual_in_at,
          actualOut: r.actual_out_at,
          effectiveIn: r.effective_in_at,
          effectiveOut: r.effective_out_at,
          lateMinutes: r.late_minutes,
          lateTreatment: r.late_treatment as NonNullable<TimesheetRow["record"]>["lateTreatment"],
          lateCutMinutes: lateCut(r.scheduled_in_at, r.effective_in_at),
          autoCheckedOut: r.auto_checked_out,
          regularMinutes: r.regular_minutes,
          otMinutes: r.ot_minutes,
          status: r.status as AttendanceStatus,
          backdated: r.backdated,
          changeReason: r.change_reason,
        }
      : null,
  };
}

/** Every working shift on one day, with its attendance if any was recorded. */
export async function getDay(date: string, branchId: string | null, doctorId: string | null = null): Promise<TimesheetRow[]> {
  const supabase = await createClient();
  let query = supabase
    .from("shifts")
    .select(SHIFT_COLUMNS)
    .eq("shift_date", date)
    .eq("day_type", "working")
    .order("start_time");
  if (branchId) query = query.eq("branch_id", branchId);
  if (doctorId) query = query.eq("doctor_id", doctorId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the day: ${error.message}`);
  return ((data ?? []) as unknown as ShiftRow[]).map(toRow).sort((a, b) =>
    a.start === b.start ? a.doctorName.localeCompare(b.doctorName) : a.start.localeCompare(b.start),
  );
}

export type TodayLeaveRow = { shiftId: string; doctorName: string };

/** Doctors whose roster shows them on leave today (no branch: leave belongs to no branch). */
export async function todayLeaveDoctors(date: string): Promise<TodayLeaveRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shifts")
    .select("id, doctors(full_name)")
    .eq("shift_date", date)
    .eq("day_type", "leave");
  if (error) throw new Error(`Could not load today's leave: ${error.message}`);
  type Row = { id: string; doctors: { full_name: string } | null };
  return ((data ?? []) as unknown as Row[])
    .map((s) => ({ shiftId: s.id, doctorName: s.doctors?.full_name ?? "—" }))
    .sort((a, b) => a.doctorName.localeCompare(b.doctorName));
}

export async function getTimesheetShift(shiftId: string): Promise<TimesheetRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("shifts")
    .select(SHIFT_COLUMNS)
    .eq("id", shiftId)
    .eq("day_type", "working")
    .maybeSingle();
  return data ? toRow(data as unknown as ShiftRow) : null;
}

/**
 * How long the "who's working" board waits before calling a missing check-in
 * a no-show. The default late grace; a branch with a different grace only
 * shifts when the amber marker appears, never anyone's pay.
 */
export const GRACE_MINUTES = DEFAULT_ROUNDING.lateGrace;

/**
 * Whether a shift's start plus the grace band has passed. Until then a
 * missing check-in is not a no-show (Demo audit B-07).
 */
export function startedPastGrace(date: string, start: string, timeZone: string): boolean {
  return zonedInstant(date, start, timeZone).getTime() + GRACE_MINUTES * 60_000 <= Date.now();
}

export type StaleOpenRow = {
  shiftId: string;
  actualIn: string;
  start: string;
  end: string;
  doctorName: string;
  branchName: string;
};

/**
 * Shifts, from any day, still checked in past the org's "forgot to check
 * out" limit. The today-only board never showed them, which is how one ran
 * to 24 h unnoticed (Demo audit B-04). Capped at 20: it is an alert list.
 */
export async function staleOpenShifts(limitHours: number): Promise<StaleOpenRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_records")
    .select("shift_id, actual_in_at, shifts(start_time, end_time), doctors(full_name), branches(short_name)")
    .not("actual_in_at", "is", null)
    .is("actual_out_at", null)
    .lt("actual_in_at", new Date(Date.now() - limitHours * 3_600_000).toISOString())
    .order("actual_in_at")
    .limit(20);
  if (error) throw new Error(`Could not load open check-ins: ${error.message}`);
  type R = {
    shift_id: string;
    actual_in_at: string;
    shifts: { start_time: string | null; end_time: string | null } | null;
    doctors: { full_name: string } | null;
    branches: { short_name: string } | null;
  };
  return ((data ?? []) as unknown as R[]).map((a) => ({
    shiftId: a.shift_id,
    actualIn: a.actual_in_at,
    start: (a.shifts?.start_time ?? "").slice(0, 5),
    end: (a.shifts?.end_time ?? "").slice(0, 5),
    doctorName: a.doctors?.full_name ?? "—",
    branchName: a.branches?.short_name ?? "—",
  }));
}
