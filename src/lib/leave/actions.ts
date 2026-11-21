"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { canSelf, getCurrentUser } from "@/lib/auth/session";
import { addDays, isIsoDate } from "@/lib/dates";
import { notifyLeaveDecision, notifyLeaveFiled, notifyLeaveSecondStage } from "@/lib/email/notify";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;

async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!canSelf(user, "self.leave")) redirect("/app");
  return user;
}

function done(paths: string[]) {
  revalidatePath("/app/leave", "layout");
  // Approval rewrites the roster and what the timesheet expects.
  for (const p of paths) revalidatePath(p, "layout");
}

/** Every date from `from` to `to`, inclusive. */
function range(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length <= 31; d = addDays(d, 1)) out.push(d);
  return out;
}

export async function applyLeaveAction(_previous: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = {
    doctorId: String(formData.get("doctorId") ?? ""),
    type: String(formData.get("type") ?? ""),
    from: String(formData.get("from") ?? ""),
    to: String(formData.get("to") ?? ""),
    reason: String(formData.get("reason") ?? ""),
  };
  const fields: Record<string, string> = {};
  if (!UUID.test(values.doctorId)) fields.doctorId = "Choose a doctor.";
  if (!values.type) fields.type = "Choose a leave type.";
  if (!isIsoDate(values.from)) fields.from = "Choose the first day.";
  const to = values.to || values.from;
  if (values.to && !isIsoDate(values.to)) fields.to = "Choose the last day.";
  else if (isIsoDate(values.from) && to < values.from) fields.to = "The last day is before the first.";
  else if (isIsoDate(values.from) && range(values.from, to).length > 31) fields.to = "At most 31 days in one request.";
  if (values.reason.length > 500) fields.reason = "Keep the reason under 500 characters.";
  if (Object.keys(fields).length) return { ok: false, error: "Check the highlighted fields.", fields, values };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_leave", {
    p_doctor_id: values.doctorId,
    p_leave_type: values.type,
    p_dates: range(values.from, to),
    p_reason: values.reason,
  });
  if (error) return { ok: false, error: error.message, values };

  await notifyLeaveFiled(data, user.userId);
  done(["/app/schedule", "/app/timesheets"]);
  redirect(`/app/leave/${data}?notice=${encodeURIComponent("Leave request filed.")}`);
}

async function act(
  id: string,
  run: () => PromiseLike<{ error: { message: string } | null }>,
  ok: string,
  onSuccess?: () => Promise<void>,
) {
  if (!UUID.test(id)) redirect("/app/leave");
  const { error } = await run();
  if (!error && onSuccess) await onSuccess();
  done(["/app/schedule", "/app/timesheets"]);
  redirect(`/app/leave/${id}?notice=${encodeURIComponent(error ? `Could not save: ${error.message}` : ok)}`);
}

export async function approveLeaveAction(id: string, formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: step } = await supabase.rpc("leave_step", { p_request_id: id });
  await act(
    id,
    () => supabase.rpc("decide_leave", { p_request_id: id, p_approve: true, p_note: String(formData.get("note") ?? "") }),
    step === "first"
      ? "First approval recorded. It now goes to the second approver."
      : "Approved. The roster now shows these days as leave.",
    // A first-of-two approval isn't a decision yet: it goes on to the second
    // approver, and the doctor only hears once it's final.
    step === "first" ? () => notifyLeaveSecondStage(id, user.userId) : () => notifyLeaveDecision(id, user.userId),
  );
}

export async function rejectLeaveAction(id: string, formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  await act(
    id,
    () => supabase.rpc("decide_leave", { p_request_id: id, p_approve: false, p_note: String(formData.get("note") ?? "") }),
    "Rejected.",
    () => notifyLeaveDecision(id, user.userId),
  );
}

export async function withdrawLeaveAction(id: string) {
  await requireUser();
  const supabase = await createClient();
  await act(
    id,
    () => supabase.rpc("withdraw_leave", { p_request_id: id }),
    "Withdrawn. Any approved days were put back on the roster as drafts.",
  );
}
