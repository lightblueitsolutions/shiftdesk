"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { optionalPhone } from "@/lib/phone";
import { autoCheckoutToDb, parseAutoCheckoutForm, parseRulesForm, rulesToDb } from "@/lib/attendance-rules";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";

/**
 * `entity_id` is never read from the form.
 *
 * It comes from the signed-in user's own row, so a crafted post cannot create
 * a branch inside somebody else's organisation. RLS would reject it anyway;
 * this makes the attempt impossible to express in the first place.
 */
const branchSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter the branch's full name.")
    .max(120, "Keep the full name under 120 characters."),
  shortName: z
    .string()
    .trim()
    .min(1, "Enter a short name.")
    .max(30, "Keep the short name under 30 characters."),
  branchCode: z
    .string()
    .trim()
    .max(20, "Keep the code under 20 characters.")
    .optional()
    .transform((v) => v || null),
  address: z
    .string()
    .trim()
    .max(400, "Keep the address under 400 characters.")
    .optional()
    .transform((v) => v || null),
  phone: optionalPhone,
  email: z
    .union([z.literal(""), z.email("Enter a valid email address.")])
    .optional()
    .transform((v) => v || null),
  branchManagerUserId: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null),
  isActive: z.coerce.boolean(),
  minWeeklyOffDays: z.coerce
    .number()
    .int("Use a whole number of days.")
    .min(0, "Cannot be negative.")
    .max(7, "A week has 7 days."),
  minRestMinutes: z
    .union([z.literal(""), z.coerce.number().int().min(0).max(2880)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : Number(v))),
  maxHoursPerDay: z
    .union([z.literal(""), z.coerce.number().int().min(1).max(24)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : Number(v))),
  defaultCasualLeaveQuota: z.coerce
    .number()
    .int("Use a whole number of days.")
    .min(0, "Cannot be negative.")
    .max(365, "That is more than a year."),
  defaultLateWaiverQuota: z.coerce
    .number()
    .int("Use a whole number.")
    .min(0, "Cannot be negative.")
    .max(100, "That is unusually high."),
  lateAlertThresholdMinutes: z
    .union([z.literal(""), z.coerce.number().int().min(1).max(600)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : Number(v))),
  lateAlertOccurrences: z
    .union([z.literal(""), z.coerce.number().int().min(1).max(100)])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : Number(v))),
  lateAlertRecipientUserId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null)),
  scheduledAlertRecipientUserId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null)),
  pushNotificationsEnabled: z.coerce.boolean(),
}).refine(
  (v) => {
    const set = [v.lateAlertThresholdMinutes != null, v.lateAlertOccurrences != null, v.lateAlertRecipientUserId != null];
    return set.every((s) => s) || set.every((s) => !s);
  },
  { message: "Set the threshold, occurrences and recipient together, or leave all three blank.", path: ["lateAlertRecipientUserId"] },
);

function readForm(formData: FormData) {
  return {
    fullName: String(formData.get("fullName") ?? ""),
    shortName: String(formData.get("shortName") ?? ""),
    branchCode: String(formData.get("branchCode") ?? ""),
    address: String(formData.get("address") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    branchManagerUserId: String(formData.get("branchManagerUserId") ?? ""),
    isActive: formData.get("isActive") === "on",
    minWeeklyOffDays: String(formData.get("minWeeklyOffDays") ?? ""),
    minRestMinutes: String(formData.get("minRestMinutes") ?? ""),
    maxHoursPerDay: String(formData.get("maxHoursPerDay") ?? ""),
    defaultCasualLeaveQuota: String(formData.get("defaultCasualLeaveQuota") ?? ""),
    defaultLateWaiverQuota: String(formData.get("defaultLateWaiverQuota") ?? ""),
    lateAlertThresholdMinutes: String(formData.get("lateAlertThresholdMinutes") ?? ""),
    lateAlertOccurrences: String(formData.get("lateAlertOccurrences") ?? ""),
    lateAlertRecipientUserId: String(formData.get("lateAlertRecipientUserId") ?? ""),
    scheduledAlertRecipientUserId: String(formData.get("scheduledAlertRecipientUserId") ?? ""),
    pushNotificationsEnabled: formData.get("pushNotificationsEnabled") === "on",
  };
}

export async function saveBranchAction(
  branchId: string | null,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "branches.manage")) {
    return { ok: false, error: "You do not have permission to edit branches." };
  }

  const parsed = branchSchema.safeParse(readForm(formData));
  // Rounding and auto checkout overrides: only read while their switch is on.
  const ownRounding = formData.get("ownRounding") === "on";
  const ownAuto = formData.get("ownAutoCheckout") === "on";
  const rules = ownRounding ? parseRulesForm(formData) : null;
  const auto = ownAuto ? parseAutoCheckoutForm(formData) : null;
  if (!parsed.success || (rules && !rules.ok) || (auto && !auto.ok)) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fields: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(rules && !rules.ok ? rules.fields : {}),
        ...(auto && !auto.ok ? auto.fields : {}),
      },
      values: formValues(formData),
    };
  }

  const v = parsed.data;
  const row = {
    full_name: v.fullName,
    short_name: v.shortName,
    branch_code: v.branchCode,
    address: v.address,
    phone: v.phone,
    email: v.email,
    branch_manager_user_id: v.branchManagerUserId,
    is_active: v.isActive,
    min_weekly_off_days: v.minWeeklyOffDays,
    min_rest_minutes: v.minRestMinutes,
    max_hours_per_day: v.maxHoursPerDay,
    default_casual_leave_quota: v.defaultCasualLeaveQuota,
    default_late_waiver_quota: v.defaultLateWaiverQuota,
    late_alert_threshold_minutes: v.lateAlertThresholdMinutes,
    late_alert_occurrences: v.lateAlertOccurrences,
    late_alert_recipient_user_id: v.lateAlertRecipientUserId,
    scheduled_alert_recipient_user_id: v.scheduledAlertRecipientUserId,
    push_notifications_enabled: v.pushNotificationsEnabled,
    rounding_rules: rules?.ok ? rulesToDb(rules.value) : null,
    auto_checkout: auto?.ok ? autoCheckoutToDb(auto.value) : null,
  };

  const supabase = await createClient();

  // Needed below to tell "no one has chosen an approver yet" apart from "this
  // branch already had a manager assigned" once the update below overwrites it.
  const previousManagerId = branchId
    ? (await supabase.from("branches").select("branch_manager_user_id").eq("id", branchId).single()).data
        ?.branch_manager_user_id ?? null
    : null;

  const { data: saved, error } = branchId
    ? await supabase.from("branches").update(row).eq("id", branchId).select("id").single()
    : await supabase
        .from("branches")
        .insert({ ...row, entity_id: user.entity.id })
        .select("id")
        .single();

  if (error) {
    // 23505 is a unique violation; the only unique key a user can collide on
    // here is the branch code, so name it rather than showing raw SQL.
    if (error.code === "23505") {
      return {
        ok: false,
        error: "That branch code is already used by another branch.",
        fields: { branchCode: "Already in use." },
        values: formValues(formData),
      };
    }
    // P0402 is the plan's branch cap (app.guard_plan_branch_cap); its message
    // is already written for the user.
    if (error.code === "P0402") {
      return { ok: false, error: error.message, values: formValues(formData) };
    }
    return {
      ok: false,
      error: `Could not save the branch: ${error.message}`,
      values: formValues(formData),
    };
  }

  if (saved && v.branchManagerUserId !== previousManagerId) {
    await applyManagerAsDefaultApprover(supabase, user.entity.id, saved.id, previousManagerId, v.branchManagerUserId);
  }

  revalidatePath("/app", "layout");
  redirect("/app/branches");
}

/**
 * Ibrahim: "the branch manager will, by default, be the approver for that
 * branch... this can be changed, obviously." So assigning or changing a
 * branch's manager carries that person over to `branch_approval_rules` as
 * the first approver for both leave and regularisation at this branch —
 * but only where the rule is still following the manager (no rule yet, or
 * the rule's first approver is the manager being replaced). A rule someone
 * deliberately pointed at a different person is left alone; Settings >
 * Approvals remains the place to override or clear it by hand.
 */
async function applyManagerAsDefaultApprover(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entityId: string,
  branchId: string,
  previousManagerId: string | null,
  newManagerId: string | null,
) {
  const { data: rules } = await supabase
    .from("branch_approval_rules")
    .select("kind, first_approver_user_id, second_approver_user_id")
    .eq("branch_id", branchId);
  const byKind = new Map((rules ?? []).map((r) => [r.kind, r]));

  for (const kind of ["leave", "regularisation"] as const) {
    const existing = byKind.get(kind);
    const followsManager = !existing || existing.first_approver_user_id === previousManagerId;
    if (!followsManager) continue;

    if (!newManagerId) {
      if (existing) await supabase.from("branch_approval_rules").delete().eq("branch_id", branchId).eq("kind", kind);
      continue;
    }
    // The second approver must differ from the first; if the new manager is
    // already the named second approver, leave this rule for a human to sort out.
    if (existing?.second_approver_user_id === newManagerId) continue;

    await supabase.from("branch_approval_rules").upsert(
      {
        entity_id: entityId,
        branch_id: branchId,
        kind,
        first_approver_user_id: newManagerId,
        second_approver_user_id: existing?.second_approver_user_id ?? null,
      },
      { onConflict: "entity_id,branch_id,kind" },
    );
  }
}
