import "server-only";

import { addDays, zonedInstant } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

/** What each recorded table is called on screen. */
export const TABLE_LABEL: Record<string, string> = {
  entities: "Organisation",
  branches: "Branch",
  branch_checkin_locations: "Check-in location",
  round_off_bands: "Round-off band",
  users: "User",
  ai_connections: "AI connection",
  roles: "Role",
  role_permissions: "Role permission",
  user_branches: "User branch access",
  doctors: "Doctor",
  doctor_branches: "Doctor branch",
  doctor_branch_rates: "Doctor rate",
  shift_templates: "Weekly template",
  shift_template_days: "Template day",
  shifts: "Shift",
  attendance_records: "Attendance",
  regularisation_requests: "Regularisation",
  leave_requests: "Leave request",
  shift_swap_requests: "Shift swap",
  shift_offers: "Open shift",
  shift_offer_claims: "Open shift claim",
  wage_periods: "Wage period",
  fee_calculations: "Fee calculation",
  fee_line_items: "Fee line",
  doctor_feedback: "Complaint / review",
  branch_approval_rules: "Approval rule",
};

export type ActivityRow = {
  id: string;
  occurredAt: string;
  actorName: string | null;
  table: string;
  action: "insert" | "update" | "delete";
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  context: string | null;
  /** LBIT v6.1 §22.7: the AI app's name when the change was made through an AI connection. */
  viaAi: string | null;
};

export const PAGE_SIZE = 50;

/** Every audit_logs entry for one record, oldest first — the full history of one row, not a page of many. */
export async function listRecordHistory(table: string, recordId: string, limit = 50): Promise<ActivityRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, occurred_at, table_name, action, field_name, old_value, new_value, context, via_ai, actor:users!audit_logs_actor_fkey(full_name)")
    .eq("table_name", table)
    .eq("record_id", recordId)
    .order("occurred_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(limit);
  if (error) throw new Error(`Could not load the history: ${error.message}`);
  const raw = (data ?? []) as unknown as {
    id: string;
    occurred_at: string;
    table_name: string;
    action: ActivityRow["action"];
    field_name: string | null;
    old_value: string | null;
    new_value: string | null;
    context: string | null;
    via_ai: string | null;
    actor: { full_name: string } | null;
  }[];
  return raw.map((r) => ({
    id: r.id,
    occurredAt: r.occurred_at,
    actorName: r.actor?.full_name ?? null,
    table: r.table_name,
    action: r.action,
    field: r.field_name,
    oldValue: r.old_value,
    newValue: r.new_value,
    context: r.context,
    viaAi: r.via_ai,
  }));
}

export type ActivityFilter = { table: string | null; from: string | null; to: string | null; page: number; timeZone: string };

/** One page of the trail, newest first, plus whether another page follows. */
export async function listActivity(f: ActivityFilter): Promise<{ rows: ActivityRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (f.page - 1) * PAGE_SIZE;
  let query = supabase
    .from("audit_logs")
    .select(
      "id, occurred_at, table_name, action, field_name, old_value, new_value, context, via_ai, actor:users!audit_logs_actor_fkey(full_name)",
    )
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + PAGE_SIZE);
  if (f.table) query = query.eq("table_name", f.table);
  // Dates are days on the organisation's clock.
  if (f.from) query = query.gte("occurred_at", zonedInstant(f.from, "00:00", f.timeZone).toISOString());
  if (f.to) query = query.lt("occurred_at", zonedInstant(addDays(f.to, 1), "00:00", f.timeZone).toISOString());
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the activity log: ${error.message}`);
  const raw = (data ?? []) as unknown as {
    id: string;
    occurred_at: string;
    table_name: string;
    action: ActivityRow["action"];
    field_name: string | null;
    old_value: string | null;
    new_value: string | null;
    context: string | null;
    via_ai: string | null;
    actor: { full_name: string } | null;
  }[];
  return {
    more: raw.length > PAGE_SIZE,
    rows: raw.slice(0, PAGE_SIZE).map((r) => ({
      id: r.id,
      occurredAt: r.occurred_at,
      actorName: r.actor?.full_name ?? null,
      table: r.table_name,
      action: r.action,
      field: r.field_name,
      oldValue: r.old_value,
      newValue: r.new_value,
      context: r.context,
      viaAi: r.via_ai,
    })),
  };
}
