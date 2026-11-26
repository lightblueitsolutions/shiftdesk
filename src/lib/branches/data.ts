import "server-only";

import { autoCheckoutFromDb, rulesFromDb, type AutoCheckout, type RoundingRules } from "@/lib/attendance-rules";
import { createClient } from "@/lib/supabase/server";

export type BranchListRow = {
  id: string;
  fullName: string;
  shortName: string;
  branchCode: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  managerName: string | null;
};

export type BranchDetail = {
  id: string;
  fullName: string;
  shortName: string;
  branchCode: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  branchManagerUserId: string | null;
  roundOffStepMinutes: number;
  /** Null: follows the organisation. */
  roundingRules: RoundingRules | null;
  autoCheckout: AutoCheckout | null;
  minWeeklyOffDays: number;
  minRestMinutes: number | null;
  maxHoursPerDay: number | null;
  defaultCasualLeaveQuota: number;
  defaultLateWaiverQuota: number;
  lateAlertThresholdMinutes: number | null;
  lateAlertOccurrences: number | null;
  lateAlertRecipientUserId: string | null;
  scheduledAlertRecipientUserId: string | null;
  pushNotificationsEnabled: boolean;
};

const LIST_COLUMNS =
  "id, full_name, short_name, branch_code, phone, email, is_active, branch_manager_user_id";

const DETAIL_COLUMNS = `${LIST_COLUMNS}, address, round_off_step_minutes, min_weekly_off_days, min_rest_minutes, max_hours_per_day, default_casual_leave_quota, default_late_waiver_quota, late_alert_threshold_minutes, late_alert_occurrences, late_alert_recipient_user_id, scheduled_alert_recipient_user_id, push_notifications_enabled, rounding_rules, auto_checkout`;

/**
 * Every branch the caller may see.
 *
 * No entity filter is written here on purpose: Row Level Security already
 * scopes the table to the caller's entity, and a branch-scoped user to their
 * own branches. Repeating the filter in the query would make it look as though
 * the isolation lived in this file, and the next person could then "simplify"
 * it away.
 */
export async function listBranches(): Promise<BranchListRow[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("branches")
    .select(LIST_COLUMNS)
    .order("is_active", { ascending: false })
    .order("full_name");

  if (error) throw new Error(`Could not load branches: ${error.message}`);

  const managerIds = [
    ...new Set(
      (data ?? [])
        .map((row) => row.branch_manager_user_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const managers = new Map<string, string>();
  if (managerIds.length > 0) {
    const { data: users } = await supabase
      .from("users")
      .select("id, full_name")
      .in("id", managerIds);
    for (const user of users ?? []) managers.set(user.id, user.full_name);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    shortName: row.short_name,
    branchCode: row.branch_code,
    phone: row.phone,
    email: row.email,
    isActive: row.is_active,
    managerName: row.branch_manager_user_id
      ? (managers.get(row.branch_manager_user_id) ?? null)
      : null,
  }));
}

export async function getBranch(id: string): Promise<BranchDetail | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("branches")
    .select(DETAIL_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (!data) return null;

  return {
    id: data.id,
    fullName: data.full_name,
    shortName: data.short_name,
    branchCode: data.branch_code,
    address: data.address,
    phone: data.phone,
    email: data.email,
    isActive: data.is_active,
    branchManagerUserId: data.branch_manager_user_id,
    roundOffStepMinutes: data.round_off_step_minutes,
    roundingRules: rulesFromDb(data.rounding_rules),
    autoCheckout: autoCheckoutFromDb(data.auto_checkout),
    minWeeklyOffDays: data.min_weekly_off_days,
    minRestMinutes: data.min_rest_minutes,
    maxHoursPerDay: data.max_hours_per_day,
    defaultCasualLeaveQuota: data.default_casual_leave_quota,
    defaultLateWaiverQuota: data.default_late_waiver_quota,
    lateAlertThresholdMinutes: data.late_alert_threshold_minutes,
    lateAlertOccurrences: data.late_alert_occurrences,
    lateAlertRecipientUserId: data.late_alert_recipient_user_id,
    scheduledAlertRecipientUserId: data.scheduled_alert_recipient_user_id,
    pushNotificationsEnabled: data.push_notifications_enabled,
  };
}

/** Candidates for the branch manager field: active users in this entity. */
export async function listManagerCandidates(): Promise<
  { id: string; fullName: string; username: string }[]
> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("users")
    .select("id, full_name, username")
    .eq("is_active", true)
    .order("full_name");

  return (data ?? []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    username: row.username,
  }));
}
