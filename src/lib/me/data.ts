import "server-only";

import { addDays } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type DayRow = {
  shiftId: string;
  date: string;
  dayType: "working" | "weekly_off" | "off_day" | "leave";
  start: string | null;
  end: string | null;
  branchName: string | null;
  note: string | null;
  draft: boolean;
  attendance: {
    status: string;
    actualIn: string | null;
    actualOut: string | null;
    lateMinutes: number | null;
    lateTreatment: string;
    regularMinutes: number | null;
    otMinutes: number | null;
  } | null;
  pendingRegularisation: boolean;
};

/** One doctor's days from `from` to `to`, with attendance where recorded. RLS hides drafts from the doctor. */
export async function doctorDays(doctorId: string, from: string, to: string): Promise<DayRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shifts")
    .select(
      "id, shift_date, day_type, start_time, end_time, note, publish_status, branches(short_name), attendance_records(status, actual_in_at, actual_out_at, late_minutes, late_treatment, regular_minutes, ot_minutes), regularisation_requests(status)",
    )
    .eq("doctor_id", doctorId)
    .gte("shift_date", from)
    .lte("shift_date", to)
    .order("shift_date")
    .order("start_time");
  if (error) throw new Error(`Could not load the schedule: ${error.message}`);
  type A = {
    status: string;
    actual_in_at: string | null;
    actual_out_at: string | null;
    late_minutes: number | null;
    late_treatment: string;
    regular_minutes: number | null;
    ot_minutes: number | null;
  };
  type S = {
    id: string;
    shift_date: string;
    day_type: DayRow["dayType"];
    start_time: string | null;
    end_time: string | null;
    note: string | null;
    publish_status: string;
    branches: { short_name: string } | null;
    attendance_records: A[] | A | null;
    regularisation_requests: { status: string }[] | null;
  };
  return ((data ?? []) as unknown as S[]).map((s) => {
    const a = Array.isArray(s.attendance_records) ? (s.attendance_records[0] ?? null) : s.attendance_records;
    return {
      shiftId: s.id,
      date: s.shift_date,
      dayType: s.day_type,
      start: s.start_time,
      end: s.end_time,
      branchName: s.branches?.short_name ?? null,
      note: s.note,
      draft: s.publish_status !== "published",
      attendance: a
        ? {
            status: a.status,
            actualIn: a.actual_in_at,
            actualOut: a.actual_out_at,
            lateMinutes: a.late_minutes,
            lateTreatment: a.late_treatment,
            regularMinutes: a.regular_minutes,
            otMinutes: a.ot_minutes,
          }
        : null,
      pendingRegularisation: (s.regularisation_requests ?? []).some((r) => r.status === "pending"),
    };
  });
}

export function windowAround(today: string) {
  return { past: addDays(today, -30), future: addDays(today, 27) };
}

export async function scheduleDoctors(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("doctors").select("id, full_name").eq("is_active", true).order("full_name");
  return (data ?? []).map((d) => ({ id: d.id, name: d.full_name }));
}
