"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser } from "@/lib/auth/session";
import { notifyOfferClaimed, notifyOfferDecision, notifyOfferPosted, notifySwapState } from "@/lib/email/notify";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireManager() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "requests.manage")) redirect("/app/requests");
  return user;
}

function refresh() {
  revalidatePath("/app/requests", "layout");
  revalidatePath("/app/schedule", "layout");
  revalidatePath("/app/timesheets", "layout");
}

function go(path: string, notice: string): never {
  redirect(`${path}?notice=${encodeURIComponent(notice)}`);
}

export async function requestSwapAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  const shiftId = String(formData.get("shiftId") ?? "");
  const [doctorId, otherShift] = String(formData.get("counterparty") ?? "").split("|");
  const note = String(formData.get("note") ?? "").slice(0, 500);
  if (!UUID.test(shiftId)) return { ok: false, error: "Choose the shift to swap." };
  if (!UUID.test(doctorId ?? "")) return { ok: false, error: "Choose who takes it.", fields: { counterparty: "Choose a doctor." } };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_swap", {
    p_requester_shift_id: shiftId,
    p_counterparty_doctor_id: doctorId,
    p_counterparty_shift_id: otherShift && UUID.test(otherShift) ? otherShift : null,
    p_note: note,
  });
  if (error) return { ok: false, error: error.message, values: { counterparty: String(formData.get("counterparty") ?? ""), note } };
  await notifySwapState(data, user.userId);
  refresh();
  go(`/app/requests/swap/${data}`, "Swap raised.");
}

async function swapStep(id: string, fn: "respond_swap" | "decide_swap" | "withdraw_swap", yes: boolean, reason: string, ok: string) {
  const user = await requireManager();
  if (!UUID.test(id)) redirect("/app/requests");
  const supabase = await createClient();
  const { error } =
    fn === "withdraw_swap"
      ? await supabase.rpc("withdraw_swap", { p_swap_id: id })
      : fn === "respond_swap"
        ? await supabase.rpc("respond_swap", { p_swap_id: id, p_accept: yes, p_reason: reason })
        : await supabase.rpc("decide_swap", { p_swap_id: id, p_approve: yes, p_reason: reason });
  if (!error && fn !== "withdraw_swap") await notifySwapState(id, user.userId);
  refresh();
  go(`/app/requests/swap/${id}`, error ? `Could not save: ${error.message}` : ok);
}

const reasonOf = (f: FormData) => String(f.get("reason") ?? "").slice(0, 500);

export async function acceptSwapAction(id: string, f: FormData) {
  await swapStep(id, "respond_swap", true, reasonOf(f), "Recorded: the other doctor accepted.");
}
export async function declineSwapAction(id: string, f: FormData) {
  await swapStep(id, "respond_swap", false, reasonOf(f), "Recorded: the other doctor declined.");
}
export async function approveSwapAction(id: string, f: FormData) {
  await swapStep(id, "decide_swap", true, reasonOf(f), "Approved. The roster now shows the swapped shifts.");
}
export async function rejectSwapAction(id: string, f: FormData) {
  await swapStep(id, "decide_swap", false, reasonOf(f), "Rejected.");
}
export async function withdrawSwapAction(id: string) {
  await swapStep(id, "withdraw_swap", false, "", "Withdrawn.");
}

export async function postOfferAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  const shiftId = String(formData.get("shiftId") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 500);
  if (!UUID.test(shiftId)) return { ok: false, error: "Choose the shift to offer." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("post_offer", { p_shift_id: shiftId, p_note: note });
  if (error) return { ok: false, error: error.message, values: { note } };
  await notifyOfferPosted(data, user.userId);
  refresh();
  go(`/app/requests/offer/${data}`, "Shift offered. The first valid claim wins.");
}

async function offerStep(
  id: string,
  run: (s: Awaited<ReturnType<typeof createClient>>) => PromiseLike<{ error: { message: string } | null }>,
  ok: string,
  after?: (userId: string) => Promise<void>,
) {
  const user = await requireManager();
  if (!UUID.test(id)) redirect("/app/requests");
  const supabase = await createClient();
  const { error } = await run(supabase);
  if (!error && after) await after(user.userId);
  refresh();
  go(`/app/requests/offer/${id}`, error ? `Could not save: ${error.message}` : ok);
}

export async function claimOfferAction(id: string, f: FormData) {
  const doctorId = String(f.get("doctorId") ?? "");
  await offerStep(id, (s) => s.rpc("claim_offer", { p_offer_id: id, p_doctor_id: doctorId }), "Claim recorded.", (actor) => notifyOfferClaimed(id, actor, doctorId));
}
async function decideOffer(id: string, approve: boolean, ok: string) {
  const user = await requireManager();
  if (!UUID.test(id)) redirect("/app/requests");
  const supabase = await createClient();
  // The winning claimant, captured before the call: a decline recycles this
  // row's "won" status onto the next claimant in line, so this is the only
  // point at which the doctor being decided on can still be read.
  const { data: winner } = await supabase.from("shift_offer_claims").select("doctor_id").eq("offer_id", id).eq("status", "won").maybeSingle();
  const { error } = await supabase.rpc("confirm_offer", { p_offer_id: id, p_approve: approve });
  if (!error && winner) await notifyOfferDecision(id, winner.doctor_id, approve, user.userId);
  // A turned-down claim hands the offer to the next claimant, who now needs confirming.
  if (!error && !approve) await notifyOfferClaimed(id, user.userId);
  refresh();
  go(`/app/requests/offer/${id}`, error ? `Could not save: ${error.message}` : ok);
}

export async function confirmOfferAction(id: string) {
  await decideOffer(id, true, "Confirmed. The shift has moved to the winning doctor.");
}
export async function declineClaimAction(id: string) {
  await decideOffer(id, false, "Claim turned down. The next claimant, if any, is now first.");
}
export async function withdrawOfferAction(id: string) {
  await offerStep(id, (s) => s.rpc("withdraw_offer", { p_offer_id: id }), "Offer withdrawn.");
}
