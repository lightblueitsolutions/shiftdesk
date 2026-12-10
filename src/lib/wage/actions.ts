"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

import { getShiftPayPreview, type ShiftPayPreview } from "./shift-preview";

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Called by the pop-up client component after a counter check-in/out save
 * redirects with `?payPreview=<shiftId>`. Re-checks the permission itself
 * (the redirect only decided whether to attach the param) so a crafted URL
 * gets nothing back.
 */
export async function getShiftPayPreviewAction(shiftId: string): Promise<ShiftPayPreview | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  if (!/^[0-9a-f-]{36}$/i.test(shiftId)) return null;
  return getShiftPayPreview(user, shiftId);
}

async function requireManager(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "wage.manage")) redirect("/app/wage");
  return user;
}

function back(branch: string, month: string, notice: string) {
  return `/app/wage?branch=${branch}&month=${month}&notice=${encodeURIComponent(notice)}`;
}

function readPeriod(formData: FormData) {
  const branch = String(formData.get("branch") ?? "");
  const month = String(formData.get("month") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(branch) || !MONTH.test(month)) redirect("/app/wage");
  return { branch, month };
}

async function run(formData: FormData, lock: boolean) {
  await requireManager();
  const { branch, month } = readPeriod(formData);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("calculate_wage_period", {
    p_branch_id: branch,
    p_month: `${month}-01`,
    p_lock: lock,
  });
  revalidatePath("/app/wage", "layout");
  redirect(
    back(
      branch,
      month,
      error
        ? `Could not calculate: ${error.message}`
        : lock
          ? `Report generated and the month is locked (${data} doctor${data === 1 ? "" : "s"}). Attendance for it can no longer be edited.`
          : `Calculated ${data} doctor${data === 1 ? "" : "s"} from effective attendance.`,
    ),
  );
}

export async function calculateAction(formData: FormData) {
  await run(formData, false);
}

export async function generateReportAction(formData: FormData) {
  await run(formData, true);
}

export async function reopenAction(formData: FormData) {
  const user = await requireManager();
  const { branch, month } = readPeriod(formData);
  const supabase = await createClient();
  const { error } = await supabase
    .from("wage_periods")
    .update({ status: "open", locked_at: null, locked_by_user_id: null, reopened_at: new Date().toISOString(), reopened_by_user_id: user.userId })
    .eq("branch_id", branch)
    .eq("period_month", `${month}-01`);
  revalidatePath("/app/wage", "layout");
  redirect(back(branch, month, error ? `Could not reopen: ${error.message}` : "Month reopened. Generate the report again when corrections are done."));
}

const money = (raw: FormDataEntryValue | null) => {
  const s = String(raw ?? "").trim();
  if (s === "") return 0;
  const v = Number(s);
  return Number.isFinite(v) && v >= 0 && v <= 10_000_000 ? Math.round(v * 100) / 100 : null;
};

async function afterChange(feeId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("fee_calculations").select("wage_period_id").eq("id", feeId).maybeSingle();
  if (data) await supabase.rpc("refresh_fee_totals", { p_wage_period_id: data.wage_period_id });
  revalidatePath("/app/wage", "layout");
}

export async function saveAdjustmentsAction(feeId: string, _p: FormState | null, formData: FormData): Promise<FormState> {
  await requireManager();
  const bonus = money(formData.get("bonus"));
  const deduction = money(formData.get("adhocDeduction"));
  const fields: Record<string, string> = {};
  if (bonus === null) fields.bonus = "Enter an amount of 0 or more.";
  if (deduction === null) fields.adhocDeduction = "Enter an amount of 0 or more.";
  if (Object.keys(fields).length) return { ok: false, error: "Check the highlighted amounts.", fields };

  const supabase = await createClient();
  const { error } = await supabase
    .from("fee_calculations")
    .update({ bonus_amount: bonus!, adhoc_deduction: deduction! })
    .eq("id", feeId);
  if (error) return { ok: false, error: error.message };
  await afterChange(feeId);
  return { ok: true, message: "Adjustments saved." };
}

export async function addLineItemAction(feeId: string, _p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  const label = String(formData.get("label") ?? "").trim();
  const amount = money(formData.get("amount"));
  const kind = formData.get("kind") === "deduction" ? "deduction" : "earning";
  const fields: Record<string, string> = {};
  if (label.length < 2 || label.length > 80) fields.label = "Name the fee head (2–80 characters).";
  if (!amount) fields.amount = "Enter an amount above 0.";
  if (Object.keys(fields).length) {
    return { ok: false, error: "Check the highlighted fields.", fields, values: { label, amount: String(formData.get("amount") ?? ""), kind } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("fee_line_items").insert({
    entity_id: user.entity.id,
    fee_calculation_id: feeId,
    label,
    amount: amount!,
    kind,
    created_by_user_id: user.userId,
  });
  if (error) return { ok: false, error: error.message };
  await afterChange(feeId);
  return { ok: true, message: `Added ${label}.` };
}

export async function removeLineItemAction(itemId: string, feeId: string) {
  await requireManager();
  const supabase = await createClient();
  await supabase.from("fee_line_items").delete().eq("id", itemId).eq("fee_calculation_id", feeId);
  await afterChange(feeId);
}

/**
 * Adds an incentive line to one doctor's run, or updates its amount if that
 * type is already on the run: one line per type per month keeps the YTD per
 * type unambiguous. Zero is a valid amount, so a type can appear on the slip
 * with nothing paid. Incentives are earnings, so they join gross before TDS.
 */
export async function saveIncentiveAction(feeId: string, _p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  const typeId = String(formData.get("incentiveTypeId") ?? "");
  const rawAmount = String(formData.get("amount") ?? "").trim();
  const amount = rawAmount === "" ? null : money(rawAmount);
  const fields: Record<string, string> = {};
  if (!/^[0-9a-f-]{36}$/i.test(typeId)) fields.incentiveTypeId = "Pick an incentive.";
  if (amount === null) fields.amount = "Enter an amount of 0 or more.";
  if (Object.keys(fields).length) {
    return { ok: false, error: "Check the highlighted fields.", fields, values: { incentiveTypeId: typeId, amount: rawAmount } };
  }

  const supabase = await createClient();
  const { data: type } = await supabase
    .from("incentive_types")
    .select("name, is_active")
    .eq("id", typeId)
    .maybeSingle();
  if (!type || !type.is_active) {
    return { ok: false, error: "That incentive is no longer available. Pick another.", values: { incentiveTypeId: "", amount: rawAmount } };
  }

  const { data: existing } = await supabase
    .from("fee_line_items")
    .select("id")
    .eq("fee_calculation_id", feeId)
    .eq("incentive_type_id", typeId)
    .maybeSingle();
  const { error } = existing
    ? await supabase.from("fee_line_items").update({ amount: amount!, label: type.name }).eq("id", existing.id)
    : await supabase.from("fee_line_items").insert({
        entity_id: user.entity.id,
        fee_calculation_id: feeId,
        incentive_type_id: typeId,
        label: type.name,
        amount: amount!,
        kind: "earning",
        created_by_user_id: user.userId,
      });
  if (error) return { ok: false, error: error.message, values: { incentiveTypeId: typeId, amount: rawAmount } };
  await afterChange(feeId);
  return { ok: true, message: existing ? `Updated ${type.name}.` : `Added ${type.name}.` };
}
