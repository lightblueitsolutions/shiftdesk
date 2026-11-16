import "server-only";

import { addDays } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type RegStatus = "pending" | "approved" | "rejected" | "withdrawn" | "expired";

export type RegRow = {
  id: string;
  doctorId: string;
  doctorName: string;
  shiftId: string;
  shiftDate: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  branchName: string | null;
  submittedIn: string;
  submittedOut: string;
  reason: string;
  status: RegStatus;
  decisionNote: string | null;
  approverName: string | null;
  /** Set when the first of two approvers has approved; still pending. */
  firstApprovedAt: string | null;
  firstApproverName: string | null;
  createdAt: string;
  decidedAt: string | null;
};

const COLUMNS =
  "id, doctor_id, shift_id, submitted_in_at, submitted_out_at, reason, status, decision_note, created_at, decided_at, doctors(full_name), shifts(shift_date, start_time, end_time, branches(short_name)), approver:users!regularisation_requests_approver_fkey(full_name), first_approved_at, first:users!regularisation_requests_first_approver_fkey(full_name)";

type Raw = {
  id: string;
  doctor_id: string;
  shift_id: string;
  submitted_in_at: string;
  submitted_out_at: string;
  reason: string;
  status: RegStatus;
  decision_note: string | null;
  created_at: string;
  decided_at: string | null;
  doctors: { full_name: string } | null;
  shifts: { shift_date: string; start_time: string | null; end_time: string | null; branches: { short_name: string } | null } | null;
  approver: { full_name: string } | null;
  first_approved_at: string | null;
  first: { full_name: string } | null;
};

function toRow(r: Raw): RegRow {
  return {
    id: r.id,
    doctorId: r.doctor_id,
    doctorName: r.doctors?.full_name ?? "—",
    shiftId: r.shift_id,
    shiftDate: r.shifts?.shift_date ?? "",
    scheduledStart: r.shifts?.start_time ?? null,
    scheduledEnd: r.shifts?.end_time ?? null,
    branchName: r.shifts?.branches?.short_name ?? null,
    submittedIn: r.submitted_in_at,
    submittedOut: r.submitted_out_at,
    reason: r.reason,
    status: r.status,
    decisionNote: r.decision_note,
    approverName: r.approver?.full_name ?? null,
    firstApprovedAt: r.first_approved_at,
    firstApproverName: r.first?.full_name ?? null,
    createdAt: r.created_at,
    decidedAt: r.decided_at,
  };
}

export const REGULARISATION_PAGE_SIZE = 50;

export async function listRegularisations(
  status: RegStatus | null,
  doctorId: string | null,
  page: number,
): Promise<{ rows: RegRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (page - 1) * REGULARISATION_PAGE_SIZE;
  let q = supabase
    .from("regularisation_requests")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + REGULARISATION_PAGE_SIZE);
  if (status) q = q.eq("status", status);
  if (doctorId) q = q.eq("doctor_id", doctorId);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load regularisations: ${error.message}`);
  const rows = (data ?? []) as unknown as Raw[];
  return { rows: rows.slice(0, REGULARISATION_PAGE_SIZE).map(toRow), more: rows.length > REGULARISATION_PAGE_SIZE };
}

export async function getRegularisation(id: string): Promise<RegRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("regularisation_requests").select(COLUMNS).eq("id", id).maybeSingle();
  return data ? toRow(data as unknown as Raw) : null;
}

export type RegularisableShift = {
  id: string;
  doctorId: string;
  doctorName: string;
  date: string;
  start: string;
  end: string;
  branchName: string;
  status: string;
};

/**
 * Past working shifts in the last 30 days with no worked attendance and no
 * pending request: the ones a doctor can still ask to have paid.
 */
export async function regularisableShifts(today: string, doctorId: string | null): Promise<RegularisableShift[]> {
  const supabase = await createClient();
  let q = supabase
    .from("shifts")
    .select(
      "id, doctor_id, shift_date, start_time, end_time, doctors(full_name), branches(short_name), attendance_records(status), regularisation_requests(status)",
    )
    .eq("day_type", "working")
    .gte("shift_date", addDays(today, -30))
    .lte("shift_date", today)
    .order("shift_date", { ascending: false })
    .limit(300);
  if (doctorId) q = q.eq("doctor_id", doctorId);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load shifts: ${error.message}`);
  type S = {
    id: string;
    doctor_id: string;
    shift_date: string;
    start_time: string | null;
    end_time: string | null;
    doctors: { full_name: string } | null;
    branches: { short_name: string } | null;
    attendance_records: { status: string }[] | { status: string } | null;
    regularisation_requests: { status: string }[] | null;
  };
  const list = (v: S["attendance_records"]) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  return ((data ?? []) as unknown as S[])
    .filter((s) => s.start_time && s.end_time)
    .filter((s) => !list(s.attendance_records).some((a) => a.status === "present" || a.status === "regularised"))
    .filter((s) => !(s.regularisation_requests ?? []).some((r) => r.status === "pending"))
    .map((s) => ({
      id: s.id,
      doctorId: s.doctor_id,
      doctorName: s.doctors?.full_name ?? "—",
      date: s.shift_date,
      start: s.start_time!,
      end: s.end_time!,
      branchName: s.branches?.short_name ?? "—",
      status: list(s.attendance_records)[0]?.status ?? "none",
    }));
}
