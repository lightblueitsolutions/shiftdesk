import "server-only";

import { rulesFromDb, type RoundingRules } from "@/lib/attendance-rules";
import { createClient } from "@/lib/supabase/server";

export type DoctorCategory = "permanent" | "on_call";
export type Availability = "morning" | "evening" | "both";

export type DoctorListRow = {
  id: string;
  fullName: string;
  category: DoctorCategory;
  mobile: string;
  homeBranch: string | null;
  branches: string[];
  availability: Availability | null;
  availableTill: string | null;
  isActive: boolean;
};

export type DoctorDetail = {
  id: string;
  category: DoctorCategory;
  fullName: string;
  councilName: string | null;
  registrationNumber: string | null;
  mobile: string;
  email: string | null;
  homeBranchId: string | null;
  reportingManagerUserId: string | null;
  checkinMode: "self" | "counter";
  wageCalcEnabled: boolean;
  tdsRateOverride: number | null;
  /** Zero TDS regardless of rate; shown in the form for on-call doctors only. */
  tdsExcluded: boolean;
  lateWaiverQuota: number;
  /** Permanent doctors only; null follows the branch and organisation. */
  roundingRules: RoundingRules | null;
  casualLeaveQuota: number;
  casualLeavePeriod: "monthly" | "quarterly" | "half_yearly" | "yearly";
  leaveAutoApprove: boolean;
  availability: Availability | null;
  availableTill: string | null;
  isActive: boolean;
  /** The doctor's own sign-in, when one has been created (Permanent only). */
  login: { userId: string; username: string; isActive: boolean } | null;
  /** branch id → current hourly rate (null when assigned without a rate). */
  rates: Record<string, number | null>;
};

export type BranchChoice = {
  id: string;
  name: string;
  defaultLateWaiverQuota: number;
  defaultCasualLeaveQuota: number;
};

export const DOCTORS_PAGE_SIZE = 50;

/** RLS scopes all of these to the caller's entity, as elsewhere. */
export async function listDoctors(
  category: DoctorCategory | null,
  page: number,
  branchId: string | null = null,
): Promise<{ rows: DoctorListRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (page - 1) * DOCTORS_PAGE_SIZE;

  let query = supabase
    .from("doctors")
    .select("id, full_name, category_code, mobile, home_branch_id, availability, available_till, is_active")
    .order("is_active", { ascending: false })
    .order("full_name")
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + DOCTORS_PAGE_SIZE);
  if (category) query = query.eq("category_code", category);
  if (branchId) {
    // Doctors are rostered at a branch through doctor_branches, not a column
    // on doctors itself, so the branch filter resolves to an id list first.
    const { data: atBranch } = await supabase.from("doctor_branches").select("doctor_id").eq("branch_id", branchId);
    const idsAtBranch = (atBranch ?? []).map((r) => r.doctor_id);
    if (idsAtBranch.length === 0) return { rows: [], more: false };
    query = query.in("id", idsAtBranch);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Could not load doctors: ${error.message}`);
  const more = (data ?? []).length > DOCTORS_PAGE_SIZE;
  const page_ = (data ?? []).slice(0, DOCTORS_PAGE_SIZE);
  const ids = page_.map((d) => d.id);

  const [{ data: links }, { data: branches }] = await Promise.all([
    ids.length ? supabase.from("doctor_branches").select("doctor_id, branch_id").in("doctor_id", ids) : Promise.resolve({ data: [] }),
    supabase.from("branches").select("id, short_name"),
  ]);

  const name = new Map((branches ?? []).map((b) => [b.id, b.short_name]));
  const assigned = new Map<string, string[]>();
  for (const l of links ?? []) {
    const n = name.get(l.branch_id);
    if (n) assigned.set(l.doctor_id, [...(assigned.get(l.doctor_id) ?? []), n]);
  }

  return {
    rows: page_.map((d) => ({
      id: d.id,
      fullName: d.full_name,
      category: d.category_code as DoctorCategory,
      mobile: d.mobile,
      homeBranch: d.home_branch_id ? (name.get(d.home_branch_id) ?? null) : null,
      branches: (assigned.get(d.id) ?? []).sort(),
      availability: d.availability as Availability | null,
      availableTill: d.available_till,
      isActive: d.is_active,
    })),
    more,
  };
}

/** `today` is the entity's local date; rates are read as of it. */
export async function getDoctor(id: string, today: string): Promise<DoctorDetail | null> {
  const supabase = await createClient();

  const [{ data: d }, { data: links }, { data: rates }] = await Promise.all([
    supabase.from("doctors").select("*").eq("id", id).maybeSingle(),
    supabase.from("doctor_branches").select("branch_id").eq("doctor_id", id),
    supabase
      .from("doctor_branch_rates")
      .select("branch_id, hourly_rate, effective_from, effective_to")
      .eq("doctor_id", id)
      .lte("effective_from", today)
      .or(`effective_to.is.null,effective_to.gte.${today}`),
  ]);
  if (!d) return null;

  const { data: login } = d.user_id
    ? await supabase.from("users").select("id, username, is_active").eq("id", d.user_id).maybeSingle()
    : { data: null };

  const current: Record<string, number | null> = {};
  for (const l of links ?? []) current[l.branch_id] = null;
  for (const r of rates ?? []) current[r.branch_id] = Number(r.hourly_rate);

  return {
    id: d.id,
    category: d.category_code as DoctorCategory,
    fullName: d.full_name,
    councilName: d.council_name,
    registrationNumber: d.registration_number,
    mobile: d.mobile,
    email: d.email,
    homeBranchId: d.home_branch_id,
    reportingManagerUserId: d.reporting_manager_user_id,
    checkinMode: d.checkin_mode as "self" | "counter",
    wageCalcEnabled: d.wage_calc_enabled,
    tdsRateOverride: d.tds_rate_override == null ? null : Number(d.tds_rate_override),
    tdsExcluded: d.tds_excluded,
    lateWaiverQuota: d.late_waiver_quota,
    roundingRules: rulesFromDb(d.rounding_rules),
    casualLeaveQuota: d.casual_leave_quota,
    casualLeavePeriod: d.casual_leave_period as DoctorDetail["casualLeavePeriod"],
    leaveAutoApprove: d.leave_auto_approve,
    availability: d.availability as Availability | null,
    availableTill: d.available_till,
    isActive: d.is_active,
    login: login ? { userId: login.id, username: login.username, isActive: login.is_active } : null,
    rates: current,
  };
}

export async function listBranchChoices(): Promise<BranchChoice[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("branches")
    .select("id, full_name, default_late_waiver_quota, default_casual_leave_quota")
    .eq("is_active", true)
    .order("full_name");
  return (data ?? []).map((b) => ({
    id: b.id,
    name: b.full_name,
    defaultLateWaiverQuota: b.default_late_waiver_quota,
    defaultCasualLeaveQuota: b.default_casual_leave_quota,
  }));
}

export async function listManagers(): Promise<{ id: string; fullName: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("users")
    .select("id, full_name")
    .eq("is_active", true)
    .order("full_name");
  return (data ?? []).map((u) => ({ id: u.id, fullName: u.full_name }));
}
