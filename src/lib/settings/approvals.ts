import "server-only";

import { createClient } from "@/lib/supabase/server";

export type ApprovalKind = "leave" | "regularisation";

export type ApprovalRule = {
  branchId: string;
  branchName: string;
  kind: ApprovalKind;
  firstId: string | null;
  secondId: string | null;
};

export type ApproverChoice = { id: string; name: string };

/** One row per active branch and kind; ids are null where no rule is set. */
export async function listApprovalRules(): Promise<ApprovalRule[]> {
  const supabase = await createClient();
  const [{ data: branches }, { data: rules }] = await Promise.all([
    supabase.from("branches").select("id, short_name").eq("is_active", true).order("short_name"),
    supabase.from("branch_approval_rules").select("branch_id, kind, first_approver_user_id, second_approver_user_id"),
  ]);
  const byKey = new Map((rules ?? []).map((r) => [`${r.branch_id}:${r.kind}`, r]));
  return (branches ?? []).flatMap((b) =>
    (["leave", "regularisation"] as const).map((kind) => {
      const r = byKey.get(`${b.id}:${kind}`);
      return {
        branchId: b.id,
        branchName: b.short_name,
        kind,
        firstId: r?.first_approver_user_id ?? null,
        secondId: r?.second_approver_user_id ?? null,
      };
    }),
  );
}

/**
 * Who can be named: active staff marked Approver, and entity admins. An
 * Approver reads requests and shifts across the entity, which deciding needs;
 * doctors' own logins are never offered.
 */
export async function listApproverChoices(): Promise<ApproverChoice[]> {
  const supabase = await createClient();
  const [{ data: users }, { data: doctorLogins }] = await Promise.all([
    supabase
      .from("users")
      .select("id, full_name")
      .eq("is_active", true)
      .or("is_approver.eq.true,is_entity_admin.eq.true")
      .order("full_name"),
    supabase.from("doctors").select("user_id").not("user_id", "is", null),
  ]);
  const doctors = new Set((doctorLogins ?? []).map((d) => d.user_id));
  return (users ?? []).filter((u) => !doctors.has(u.id)).map((u) => ({ id: u.id, name: u.full_name }));
}
