import "server-only";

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
    actualIn: string | null;
    actualOut: string | null;
    effectiveIn: string | null;
    effectiveOut: string | null;
    lateMinutes: number | null;
    lateTreatment: "not_late" | "within_grace" | "waived" | "deducted";
    regularMinutes: number | null;
    otMinutes: number | null;
    status: AttendanceStatus;
  } | null;
};

const SHIFT_COLUMNS =
  "id, doctor_id, branch_id, shift_date, start_time, end_time, publish_status, doctors(full_name, category_code), branches(short_name), attendance_records(actual_in_at, actual_out_at, effective_in_at, effective_out_at, late_minutes, late_treatment, regular_minutes, ot_minutes, status)";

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
        actual_in_at: string | null;
        actual_out_at: string | null;
        effective_in_at: string | null;
        effective_out_at: string | null;
        late_minutes: number | null;
        late_treatment: string;
        regular_minutes: number | null;
        ot_minutes: number | null;
        status: string;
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
          actualIn: r.actual_in_at,
          actualOut: r.actual_out_at,
          effectiveIn: r.effective_in_at,
          effectiveOut: r.effective_out_at,
          lateMinutes: r.late_minutes,
          lateTreatment: r.late_treatment as NonNullable<TimesheetRow["record"]>["lateTreatment"],
          regularMinutes: r.regular_minutes,
          otMinutes: r.ot_minutes,
          status: r.status as AttendanceStatus,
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
