import "server-only";

import { addDays, shiftMinutes, weekStartOf } from "@/lib/dates";
import { findConsecutiveRuns, hoursFromMinutes } from "@/lib/reports/calculations";
import { createClient } from "@/lib/supabase/server";

/**
 * The report catalogue (spec section 14). Every report is built from shifts,
 * attendance and leave the system already holds; none stores data of its own.
 * Each one comes back as plain columns and rows, so the page and the CSV
 * export draw from the same numbers.
 */
export const REPORTS = [
  { key: "scheduled-hours", title: "Scheduled Hours", description: "Hours rostered per doctor, with weekly offs, off days and leave." },
  { key: "attendance", title: "Attendance", description: "Shifts worked, missed and regularised, with lates waived and deducted." },
  { key: "schedule-vs-actual", title: "Schedule vs. Actual", description: "Scheduled hours against effective hours paid, per doctor." },
  { key: "leave", title: "Time-Off Summary", description: "Leave taken and pending per doctor, and casual quota left this month." },
  { key: "ot-weekly", title: "Weekly Overtime", description: "Overtime hours per doctor, rolled up by week (Sunday to Saturday, the same week as the roster)." },
  { key: "ot-monthly", title: "Monthly Overtime", description: "Overtime hours per doctor, rolled up by month." },
  { key: "seventh-day", title: "7th Consecutive Day", description: "Doctors rostered seven or more days in a row with no day off." },
] as const;

export type ReportKey = (typeof REPORTS)[number]["key"];

export function isReportKey(v: unknown): v is ReportKey {
  return REPORTS.some((r) => r.key === v);
}

export type Cell = string | number;
export type ReportTable = { columns: string[]; numeric: boolean[]; rows: Cell[][] };

/** The longest range one report may cover, so a page never loads a year of shifts. */
export const MAX_DAYS = 92;

type ShiftRow = {
  id: string;
  doctor_id: string;
  branch_id: string | null;
  shift_date: string;
  day_type: "working" | "weekly_off" | "off_day" | "leave";
  start_time: string | null;
  end_time: string | null;
};

type AttendanceRow = {
  shift_id: string;
  status: string;
  late_minutes: number | null;
  late_treatment: string;
  regular_minutes: number | null;
  ot_minutes: number | null;
  work_date: string;
  doctor_id: string;
};

const PAGE = 1000;

/** Every row of a query, a thousand at a time (PostgREST caps one response). */
async function all<T>(fetch: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await fetch(from, from + PAGE - 1);
    if (error) throw new Error(`Could not load the report: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

type Scope = { branchId: string | null; from: string; to: string };

async function doctorsIn(branchId: string | null) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("doctors")
    .select("id, full_name, category_code, casual_leave_quota, is_active, doctor_branches(branch_id)")
    .order("full_name");
  if (error) throw new Error(`Could not load doctors: ${error.message}`);
  return (data ?? [])
    .filter((d) => !branchId || (d.doctor_branches ?? []).some((b) => b.branch_id === branchId))
    .map((d) => ({ id: d.id, name: d.full_name, category: d.category_code, quota: d.casual_leave_quota, active: d.is_active }));
}

/** Shifts in range: at the branch, plus the doctors' off and leave days, which carry no branch. */
async function shiftsIn(scope: Scope, doctorIds: Set<string>) {
  const supabase = await createClient();
  const rows = await all<ShiftRow>((a, b) => {
    let q = supabase
      .from("shifts")
      .select("id, doctor_id, branch_id, shift_date, day_type, start_time, end_time")
      .gte("shift_date", scope.from)
      .lte("shift_date", scope.to)
      .order("shift_date")
      .order("id")
      .range(a, b);
    if (scope.branchId) q = q.or(`branch_id.eq.${scope.branchId},branch_id.is.null`);
    return q;
  });
  return rows.filter((s) => doctorIds.has(s.doctor_id));
}

async function attendanceIn(scope: Scope, doctorIds: Set<string>) {
  const supabase = await createClient();
  const rows = await all<AttendanceRow>((a, b) => {
    let q = supabase
      .from("attendance_records")
      .select("shift_id, status, late_minutes, late_treatment, regular_minutes, ot_minutes, work_date, doctor_id")
      .gte("work_date", scope.from)
      .lte("work_date", scope.to)
      .order("work_date")
      .order("id")
      .range(a, b);
    if (scope.branchId) q = q.eq("branch_id", scope.branchId);
    return q;
  });
  return rows.filter((r) => doctorIds.has(r.doctor_id));
}

function nextMonth(month: string): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

const hrs = hoursFromMinutes;

function scheduledMinutes(s: ShiftRow) {
  return s.day_type === "working" && s.start_time && s.end_time ? shiftMinutes(s.start_time, s.end_time) : 0;
}

function byDoctor<T extends { doctor_id: string }>(rows: T[]) {
  const map = new Map<string, T[]>();
  for (const r of rows) map.set(r.doctor_id, [...(map.get(r.doctor_id) ?? []), r]);
  return map;
}

export async function buildReport(key: ReportKey, scope: Scope, today: string): Promise<ReportTable> {
  const doctors = await doctorsIn(scope.branchId);
  const ids = new Set(doctors.map((d) => d.id));

  switch (key) {
    case "scheduled-hours": {
      const shifts = byDoctor(await shiftsIn(scope, ids));
      return {
        columns: ["Doctor", "Shifts", "Scheduled hours", "Weekly offs", "Off days", "Leave days"],
        numeric: [false, true, true, true, true, true],
        rows: doctors
          .filter((d) => shifts.has(d.id))
          .map((d) => {
            const list = shifts.get(d.id)!;
            const count = (t: ShiftRow["day_type"]) => list.filter((s) => s.day_type === t).length;
            return [d.name, count("working"), hrs(list.reduce((t, s) => t + scheduledMinutes(s), 0)), count("weekly_off"), count("off_day"), count("leave")];
          }),
      };
    }

    case "attendance": {
      const att = byDoctor(await attendanceIn(scope, ids));
      const rows = doctors
          .filter((d) => att.has(d.id))
          .map((d) => {
            const list = att.get(d.id)!;
            const st = (s: string) => list.filter((a) => a.status === s).length;
            const tr = (t: string) => list.filter((a) => a.late_treatment === t).length;
            return [
              d.name, list.length, st("present"), st("regularised"), st("missed"), st("unpaid"),
              tr("waived") + tr("deducted"), tr("waived"), tr("deducted"),
              list.reduce((t, a) => t + (a.late_treatment === "waived" || a.late_treatment === "deducted" ? (a.late_minutes ?? 0) : 0), 0),
            ];
          });
      // A total row, so the CSV ties to the Attendance Log at a glance (audit 2.20).
      const total = rows.length
        ? [["Total", ...rows[0].slice(1).map((_, i) => rows.reduce((t, r) => t + Number(r[i + 1] ?? 0), 0))]]
        : [];
      return {
        columns: ["Doctor", "Recorded shifts", "Present", "Regularised", "Missed", "Unpaid", "Lates", "Lates waived", "Lates deducted", "Late minutes"],
        numeric: [false, true, true, true, true, true, true, true, true, true],
        rows: [...rows, ...total],
      };
    }

    case "schedule-vs-actual": {
      const [shiftRows, attRows] = await Promise.all([shiftsIn(scope, ids), attendanceIn(scope, ids)]);
      const shifts = byDoctor(shiftRows.filter((s) => s.day_type === "working"));
      const att = byDoctor(attRows);
      return {
        columns: ["Doctor", "Scheduled hours", "Effective hours", "of which OT", "Difference"],
        numeric: [false, true, true, true, true],
        rows: doctors
          .filter((d) => shifts.has(d.id) || att.has(d.id))
          .map((d) => {
            const scheduled = (shifts.get(d.id) ?? []).reduce((t, s) => t + scheduledMinutes(s), 0);
            const list = att.get(d.id) ?? [];
            const effective = list.reduce((t, a) => t + (a.regular_minutes ?? 0) + (a.ot_minutes ?? 0), 0);
            const ot = list.reduce((t, a) => t + (a.ot_minutes ?? 0), 0);
            return [d.name, hrs(scheduled), hrs(effective), hrs(ot), hrs(effective - scheduled)];
          }),
      };
    }

    case "leave": {
      const supabase = await createClient();
      const dates = await all<{ doctor_id: string; leave_date: string; leave_requests: { status: string; leave_type_code: string } }>(
        (a, b) =>
          supabase
            .from("leave_request_dates")
            .select("doctor_id, leave_date, leave_requests!inner(status, leave_type_code)")
            .gte("leave_date", scope.from)
            .lte("leave_date", scope.to)
            .in("leave_requests.status", ["pending", "approved"])
            .order("leave_date")
            .range(a, b),
      );
      // Quota is monthly; "left" is for the current month, whatever the range.
      const month = today.slice(0, 7);
      const { data: thisMonth } = await supabase
        .from("leave_request_dates")
        .select("doctor_id, leave_requests!inner(status, leave_type_code)")
        .gte("leave_date", `${month}-01`)
        .lt("leave_date", nextMonth(month))
        .eq("leave_requests.leave_type_code", "casual")
        .in("leave_requests.status", ["pending", "approved"]);
      const usedNow = new Map<string, number>();
      for (const r of thisMonth ?? []) usedNow.set(r.doctor_id, (usedNow.get(r.doctor_id) ?? 0) + 1);
      const by = byDoctor(dates.filter((d) => ids.has(d.doctor_id)));
      return {
        columns: ["Doctor", "Casual taken", "Emergency taken", "Pending approval", "Casual quota / month", "Casual left this month", "Dates"],
        numeric: [false, true, true, true, true, true, false],
        rows: doctors
          .filter((d) => by.has(d.id) || d.category === "permanent")
          .filter((d) => d.active || by.has(d.id))
          .map((d) => {
            const list = by.get(d.id) ?? [];
            const taken = (t: string) => list.filter((x) => x.leave_requests.status === "approved" && x.leave_requests.leave_type_code === t).length;
            const pending = list.filter((x) => x.leave_requests.status === "pending").length;
            // Which days, not just how many (audit 2.20). "(pending)" marks undecided ones.
            const dates = list
              .map((x) => `${x.leave_date.slice(8, 10)}/${x.leave_date.slice(5, 7)}${x.leave_requests.status === "pending" ? " (pending)" : ""}`)
              .join(", ");
            return [d.name, taken("casual"), taken("emergency"), pending, d.quota, Math.max(0, d.quota - (usedNow.get(d.id) ?? 0)), dates || "—"];
          }),
      };
    }

    case "ot-weekly":
    case "ot-monthly": {
      const att = (await attendanceIn(scope, ids)).filter((a) => (a.ot_minutes ?? 0) > 0);
      const bucket = (date: string) => (key === "ot-weekly" ? weekStartOf(date) : date.slice(0, 7));
      const sums = new Map<string, { doctor: string; bucket: string; minutes: number; shifts: number }>();
      const names = new Map(doctors.map((d) => [d.id, d.name]));
      for (const a of att) {
        const k = `${a.doctor_id}|${bucket(a.work_date)}`;
        const s = sums.get(k) ?? { doctor: names.get(a.doctor_id) ?? "—", bucket: bucket(a.work_date), minutes: 0, shifts: 0 };
        s.minutes += a.ot_minutes ?? 0;
        s.shifts += 1;
        sums.set(k, s);
      }
      return {
        columns: [key === "ot-weekly" ? "Week from" : "Month", "Doctor", "Shifts with OT", "OT hours"],
        numeric: [false, false, true, true],
        rows: [...sums.values()]
          .sort((x, y) => x.bucket.localeCompare(y.bucket) || y.minutes - x.minutes)
          .map((s) => [s.bucket, s.doctor, s.shifts, hrs(s.minutes)]),
      };
    }

    case "seventh-day": {
      // Look back six days before the range so a run that started earlier is caught.
      const wide = { ...scope, from: addDays(scope.from, -6) };
      const shifts = byDoctor((await shiftsIn(wide, ids)).filter((s) => s.day_type === "working"));
      const names = new Map(doctors.map((d) => [d.id, d.name]));
      const datesByDoctor = new Map(doctors.map((d) => [d.id, (shifts.get(d.id) ?? []).map((s) => s.shift_date)]));
      const runs = findConsecutiveRuns(datesByDoctor).filter((r) => r.length >= 7 && r.end >= scope.from);
      return {
        columns: ["Doctor", "Run starts", "Run ends", "Days in a row"],
        numeric: [false, false, false, true],
        rows: runs.map((r) => [names.get(r.doctorId) ?? "—", r.start, r.end, r.length]),
      };
    }
  }
}
