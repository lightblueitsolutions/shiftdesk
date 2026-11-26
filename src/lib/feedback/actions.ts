"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser } from "@/lib/auth/session";
import { notifyFeedbackShared } from "@/lib/email/notify";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

import { CATEGORIES, type FeedbackKind } from "./data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Shared validation + insert for both the full-page and the dashboard quick-entry forms. */
async function insertFeedback(formData: FormData): Promise<{ id: string } | FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "feedback.create")) redirect("/app/feedback");

  const values = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const [doctorId, branchId] = (values.target ?? "").split("|");
  const kind = values.kind as FeedbackKind;
  const rating = Number(values.rating);
  const fields: Record<string, string> = {};
  if (!UUID.test(doctorId ?? "") || !UUID.test(branchId ?? "")) fields.target = "Choose the doctor and branch.";
  if (kind !== "complaint" && kind !== "review") fields.kind = "Choose complaint or review.";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fields.rating = "Choose 1 to 5.";
  if (kind in CATEGORIES && !CATEGORIES[kind].includes(values.category)) fields.category = "Choose a category.";
  if (values.category === "Other" && !values.categoryOther?.trim()) fields.categoryOther = "Say what it was about.";
  if ((values.comment ?? "").length > 2000) fields.comment = "Keep it under 2000 characters.";
  if (Object.keys(fields).length) return { ok: false, error: "Check the highlighted fields.", fields, values };

  const supabase = await createClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("doctor_feedback").insert({
    id,
    entity_id: user.entity.id,
    doctor_id: doctorId,
    branch_id: branchId,
    kind,
    rating,
    category: values.category,
    category_other: values.category === "Other" ? values.categoryOther.trim() : null,
    comment: values.comment?.trim() || null,
    submitted_by_user_id: user.userId,
    // Spec section 12 default: reviews visible to the doctor, complaints not.
    is_visible_to_doctor: kind === "review",
  });
  if (error) return { ok: false, error: `Could not save: ${error.message}`, values };
  revalidatePath("/app/feedback", "layout");
  return { id };
}

export async function createFeedbackAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const result = await insertFeedback(formData);
  if ("ok" in result) return result;
  redirect(`/app/feedback/${result.id}?notice=${encodeURIComponent("Recorded. Entries cannot be edited once submitted.")}`);
}

/** Same as createFeedbackAction, but returns to the dashboard instead of the feedback detail page — for the quick-entry panel there. */
export async function createQuickFeedbackAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const result = await insertFeedback(formData);
  if ("ok" in result) return result;
  redirect(`/app?notice=${encodeURIComponent("Recorded. Entries cannot be edited once submitted.")}`);
}

export async function setVisibilityAction(id: string, visible: boolean) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!UUID.test(id)) redirect("/app/feedback");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("doctor_feedback")
    .update({ is_visible_to_doctor: visible, visibility_set_by_user_id: user.userId, visibility_set_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (!error && data?.length && visible) await notifyFeedbackShared(id, user.userId);
  revalidatePath("/app/feedback", "layout");
  const notice = error
    ? `Could not change visibility: ${error.message}`
    : !data?.length
      ? "Only the doctor's reporting manager or an administrator can change visibility."
      : visible
        ? "Now visible to the doctor."
        : "Now hidden from the doctor.";
  redirect(`/app/feedback/${id}?notice=${encodeURIComponent(notice)}`);
}
