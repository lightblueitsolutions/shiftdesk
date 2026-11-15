"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

import { listApproverChoices, type ApprovalKind } from "./approvals";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const back = (notice: string) => redirect(`/app/settings?tab=approvals&notice=${encodeURIComponent(notice)}`);

/** Sets, changes or clears who approves one kind of request at one branch. */
export async function saveApprovalRuleAction(branchId: string, kind: ApprovalKind, formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!user.isEntityAdmin && !can(user, "settings.entity.manage")) back("You cannot change approvers.");
  if (!UUID.test(branchId) || (kind !== "leave" && kind !== "regularisation")) back("That branch no longer exists.");

  const first = String(formData.get("first") ?? "");
  const second = String(formData.get("second") ?? "");
  const supabase = await createClient();
  const label = kind === "leave" ? "Leave" : "Regularisation";

  if (!first) {
    const { error } = await supabase.from("branch_approval_rules").delete().eq("branch_id", branchId).eq("kind", kind);
    revalidatePath("/app/settings");
    back(error ? `Could not save: ${error.message}` : `${label}: back to the default approvers for this branch.`);
  }

  const allowed = new Set((await listApproverChoices()).map((c) => c.id));
  if (!allowed.has(first) || (second && !allowed.has(second))) back("Choose approvers from the list. Mark someone as an Approver under Users first.");
  if (second === first) back("The second approver must be a different person.");

  const { error } = await supabase.from("branch_approval_rules").upsert(
    {
      entity_id: user.entity.id,
      branch_id: branchId,
      kind,
      first_approver_user_id: first,
      second_approver_user_id: second || null,
    },
    { onConflict: "entity_id,branch_id,kind" },
  );
  revalidatePath("/app/settings");
  back(error ? `Could not save: ${error.message}` : `${label} approvers saved.`);
}
