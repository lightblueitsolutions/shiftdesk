import "server-only";

import { createClient } from "@/lib/supabase/server";

export type LeaveStatus = "pending" | "approved" | "rejected" | "withdrawn" | "expired";

export type LeaveRow = {
  id: string;
  doctorId: string;
  doctorName: string;
  typeCode: string;
  typeName: string;
  status: LeaveStatus;
  daysCount: number;
  dates: string[];
  reason: string | null;
  overQuota: boolean;
  autoApproved: boolean;
  decisionNote: string | null;
  approverName: string | null;
  /** Set when the first of two approvers has approved; still pending. */
  firstApprovedAt: string | null;
  firstApproverName: string | null;
  createdAt: string;
  decidedAt: string | null;
};

export type LeaveType = {
  code: string;
  name: string;
  description: string | null;
  hasQuota: boolean;
  minNoticeDays: number;
  allowsRetroactive: boolean;
};

const COLUMNS =
  "id, doctor_id, leave_type_code, status, days_count, reason, is_over_quota, auto_approved, decision_note, created_at, decided_at, doctors(full_name), leave_types(name), approver_name, first_approved_at, first_approver_name, leave_request_dates(leave_date)";

type Raw = {
  id: string;
  doctor_id: string;
  leave_type_code: string;
  status: string;
  days_count: number;
  reason: string | null;
  is_over_quota: boolean;
  auto_approved: boolean;
  decision_note: string | null;
  created_at: string;
  decided_at: string | null;
  doctors: { full_name: string } | null;
  leave_types: { name: string } | null;
  approver_name: string | null;
  first_approved_at: string | null;
  first_approver_name: string | null;
  leave_request_dates: { leave_date: string }[] | null;
};

function toRow(r: Raw): LeaveRow {
  return {
    id: r.id,
    doctorId: r.doctor_id,
    doctorName: r.doctors?.full_name ?? "—",
    typeCode: r.leave_type_code,
    typeName: r.leave_types?.name ?? r.leave_type_code,
    status: r.status as LeaveStatus,
    daysCount: r.days_count,
    dates: (r.leave_request_dates ?? []).map((d) => d.leave_date).sort(),
    reason: r.reason,
    overQuota: r.is_over_quota,
    autoApproved: r.auto_approved,
    decisionNote: r.decision_note,
    approverName: r.approver_name ?? null,
    firstApprovedAt: r.first_approved_at,
    firstApproverName: r.first_approver_name ?? null,
    createdAt: r.created_at,
    decidedAt: r.decided_at,
  };
}

export const LEAVE_PAGE_SIZE = 50;

/** One page of requests in one status, the approver's exceptions (over quota) first. */
export async function listLeave(
  status: LeaveStatus | null,
  doctorId: string | null,
  page: number,
): Promise<{ rows: LeaveRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (page - 1) * LEAVE_PAGE_SIZE;
  let query = supabase
    .from("leave_requests")
    .select(COLUMNS)
    .order("is_over_quota", { ascending: false })
    .order("created_at", { ascending: false })
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + LEAVE_PAGE_SIZE);
  if (status) query = query.eq("status", status);
  if (doctorId) query = query.eq("doctor_id", doctorId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load leave: ${error.message}`);
  const rows = (data ?? []) as unknown as Raw[];
  return { rows: rows.slice(0, LEAVE_PAGE_SIZE).map(toRow), more: rows.length > LEAVE_PAGE_SIZE };
}

export async function getLeave(id: string): Promise<LeaveRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("leave_requests").select(COLUMNS).eq("id", id).maybeSingle();
  return data ? toRow(data as unknown as Raw) : null;
}

export async function countPending(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("leave_requests")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  return count ?? 0;
}

export type UpcomingLeaveRow = { id: string; doctorName: string; typeName: string; dates: string[] };

/** Approved leave falling in `from`..`to` (inclusive), for the dashboard summary. */
export async function upcomingApprovedLeave(from: string, to: string): Promise<UpcomingLeaveRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leave_requests")
    .select("id, doctors(full_name), leave_types(name), leave_request_dates!inner(leave_date)")
    .eq("status", "approved")
    .gte("leave_request_dates.leave_date", from)
    .lte("leave_request_dates.leave_date", to);
  if (error) throw new Error(`Could not load upcoming leave: ${error.message}`);
  type Raw = {
    id: string;
    doctors: { full_name: string } | null;
    leave_types: { name: string } | null;
    leave_request_dates: { leave_date: string }[];
  };
  return ((data ?? []) as unknown as Raw[])
    .map((r) => ({
      id: r.id,
      doctorName: r.doctors?.full_name ?? "—",
      typeName: r.leave_types?.name ?? "—",
      dates: r.leave_request_dates.map((d) => d.leave_date).sort(),
    }))
    .sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.doctorName.localeCompare(b.doctorName));
}

export async function listLeaveTypes(): Promise<LeaveType[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("leave_types")
    .select("code, name, description, has_quota, min_notice_days, allows_retroactive")
    .eq("is_active", true)
    .order("sort_order");
  return (data ?? []).map((t) => ({
    code: t.code,
    name: t.name,
    description: t.description,
    hasQuota: t.has_quota,
    minNoticeDays: t.min_notice_days,
    allowsRetroactive: t.allows_retroactive,
  }));
}

export type LeaveDoctor = { id: string; name: string; quota: number; autoApprove: boolean };

/** On-call doctors carry no leave quota and are never rostered on fixed days, so they are left out here. */
export async function listLeaveDoctors(): Promise<LeaveDoctor[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("doctors")
    .select("id, full_name, casual_leave_quota, leave_auto_approve")
    .eq("is_active", true)
    .eq("category_code", "permanent")
    .order("full_name");
  return (data ?? []).map((d) => ({
    id: d.id,
    name: d.full_name,
    quota: d.casual_leave_quota,
    autoApprove: d.leave_auto_approve,
  }));
}

/** Casual days a doctor has pending or approved in one month (YYYY-MM). */
export async function casualDaysUsed(doctorId: string, month: string): Promise<number> {
  const supabase = await createClient();
  const start = `${month}-01`;
  const next = new Date(`${start}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const { count } = await supabase
    .from("leave_request_dates")
    .select("leave_date, leave_requests!inner(status, leave_type_code)", { count: "exact", head: true })
    .eq("doctor_id", doctorId)
    // Days the doctor was already off cost no leave (BUG-17).
    .eq("counts_toward_quota", true)
    .eq("leave_requests.leave_type_code", "casual")
    .in("leave_requests.status", ["pending", "approved"])
    .gte("leave_date", start)
    .lt("leave_date", next.toISOString().slice(0, 10));
  return count ?? 0;
}

export type LeaveConflict = { date: string; kind: "worked" | "no_shift" };

/**
 * What an approver should know before deciding (Demo audit B-13): dates the
 * doctor already worked, and dates with no shift to be absent from. A future
 * date with no shift is reported too; the roster may just not be drafted.
 */
export async function leaveConflicts(doctorId: string, dates: string[]): Promise<LeaveConflict[]> {
  if (!dates.length) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("shifts")
    .select("shift_date, day_type, attendance_records(actual_in_at)")
    .eq("doctor_id", doctorId)
    .in("shift_date", dates)
    .limit(62);
  type D = {
    shift_date: string;
    day_type: string;
    attendance_records: { actual_in_at: string | null }[] | { actual_in_at: string | null } | null;
  };
  const byDate = new Map<string, D[]>();
  for (const d of (data ?? []) as unknown as D[]) byDate.set(d.shift_date, [...(byDate.get(d.shift_date) ?? []), d]);
  const out: LeaveConflict[] = [];
  for (const date of dates) {
    const rows = byDate.get(date) ?? [];
    const worked = rows.some((r) => {
      const a = Array.isArray(r.attendance_records) ? r.attendance_records[0] : r.attendance_records;
      return Boolean(a?.actual_in_at);
    });
    // An approved request has already turned its working shifts into
    // 'leave', so a leave row counts as the day having had a shift.
    const hadShift = rows.some((r) => r.day_type === "working" || r.day_type === "leave");
    if (worked) out.push({ date, kind: "worked" });
    else if (!hadShift) out.push({ date, kind: "no_shift" });
  }
  return out;
}
