"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { notifyRegularisationAwaiting, notifyRegularisationDecision } from "@/lib/email/notify";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { record } from "@/lib/timesheets/record";
import { anchorTypedPair } from "@/lib/timesheets/anchor";

const UUID = /^[0-9a-f-]{36}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!user.doctorId && !user.isApprover && !can(user, "timesheets.view")) redirect("/app");
  return user;
}

function done() {
  revalidatePath("/app/regularisation", "layout");
  revalidatePath("/app/timesheets", "layout");
  revalidatePath("/app/my-schedule", "layout");
}

export async function submitRegularisationAction(_previous: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = {
    shiftId: String(formData.get("shiftId") ?? ""),
    in: String(formData.get("in") ?? ""),
    out: String(formData.get("out") ?? ""),
    reason: String(formData.get("reason") ?? "").trim(),
  };
  const fields: Record<string, string> = {};
  if (!UUID.test(values.shiftId)) fields.shiftId = "Choose the shift.";
  if (!TIME.test(values.in)) fields.in = "Enter the time you started.";
  if (!TIME.test(values.out)) fields.out = "Enter the time you finished.";
  if (values.reason.length < 3) fields.reason = "Say what happened.";
  if (values.reason.length > 500) fields.reason = "Keep the reason under 500 characters.";
  if (Object.keys(fields).length) return { ok: false, error: "Check the highlighted fields.", fields, values };

  const supabase = await createClient();
  const { data: shift } = await supabase
    .from("shifts")
    .select("id, doctor_id, shift_date, start_time, end_time, day_type")
    .eq("id", values.shiftId)
    .maybeSingle();
  if (!shift || shift.day_type !== "working" || !shift.start_time || !shift.end_time) {
    return { ok: false, error: "That shift is not available.", values };
  }
  if (shift.doctor_id !== user.doctorId && !can(user, "timesheets.manage")) {
    return { ok: false, error: "You can only regularise your own shifts.", values };
  }

  const tz = user.entity.timezone;
  // BUG-06: same day-picking as the counter's typed entry, so an
  // after-midnight start on an overnight shift lands on the right day.
  const anchored = anchorTypedPair(values.in, values.out, { shiftDate: shift.shift_date, start: shift.start_time, end: shift.end_time }, tz);
  const start = anchored.actualIn!;
  const end = anchored.actualOut!;
  if (end.getTime() - start.getTime() > 16 * 3600_000) {
    return { ok: false, error: "Check the highlighted fields.", fields: { out: "A shift cannot run over 16 hours." }, values };
  }
  if (start.getTime() > Date.now()) return { ok: false, error: "That shift has not started yet.", values };

  const id = crypto.randomUUID();
  const { error } = await supabase.from("regularisation_requests").insert({
    id,
    entity_id: user.entity.id,
    doctor_id: shift.doctor_id,
    shift_id: shift.id,
    submitted_in_at: start.toISOString(),
    submitted_out_at: end.toISOString(),
    reason: values.reason,
  });
  if (error) {
    const message = error.code === "23505" ? "A request for this shift is already waiting for a decision." : error.message;
    return { ok: false, error: message, values };
  }
  await notifyRegularisationAwaiting(id, "first", user.userId);
  done();
  redirect(`/app/regularisation/${id}?notice=${encodeURIComponent("Submitted. An approver will review it.")}`);
}

export async function approveRegularisationAction(id: string, formData: FormData) {
  const user = await requireUser();
  if (!UUID.test(id)) redirect("/app/regularisation");
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("regularisation_requests")
    .select("shift_id, status, submitted_in_at, submitted_out_at")
    .eq("id", id)
    .maybeSingle();
  let error: string | null = null;
  let firstStage = false;
  if (!r) error = "That request no longer exists.";
  else if (r.status !== "pending") error = "This request has already been decided.";
  else {
    // What the caller may do at this stage, checked before touching attendance.
    const { data: step } = await supabase.rpc("regularisation_step", { p_request_id: id });
    if (step !== "first" && step !== "final") error = "You are not the approver for this request at this stage.";
    else {
      // Attendance is written only on the final approval.
      if (step === "final") {
        error = await record(user, r.shift_id, {
          actualIn: new Date(r.submitted_in_at),
          actualOut: new Date(r.submitted_out_at),
          status: "regularised",
        });
      }
      if (!error) {
        const res = await supabase.rpc("decide_regularisation", {
          p_request_id: id,
          p_approve: true,
          p_note: String(formData.get("note") ?? ""),
        });
        error = res.error?.message ?? null;
      }
      firstStage = step === "first";
    }
  }
  if (!error) {
    if (firstStage) await notifyRegularisationAwaiting(id, "second", user.userId);
    else await notifyRegularisationDecision(id, user.userId);
  }
  done();
  redirect(`/app/regularisation/${id}?notice=${encodeURIComponent(error ? `Could not approve: ${error}` : firstStage
          ? "First approval recorded. It now goes to the second approver."
          : "Approved. The submitted times are now the actual times, and the usual round-off applies.")}`);
}

export async function rejectRegularisationAction(id: string, formData: FormData) {
  const user = await requireUser();
  if (!UUID.test(id)) redirect("/app/regularisation");
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_regularisation", {
    p_request_id: id,
    p_approve: false,
    p_note: String(formData.get("note") ?? ""),
  });
  if (!error) await notifyRegularisationDecision(id, user.userId);
  done();
  redirect(`/app/regularisation/${id}?notice=${encodeURIComponent(error ? `Could not reject: ${error.message}` : "Rejected.")}`);
}

export async function withdrawRegularisationAction(id: string) {
  await requireUser();
  if (!UUID.test(id)) redirect("/app/regularisation");
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_regularisation", { p_request_id: id });
  done();
  redirect(`/app/regularisation/${id}?notice=${encodeURIComponent(error ? `Could not withdraw: ${error.message}` : "Withdrawn.")}`);
}
