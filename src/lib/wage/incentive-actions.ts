"use server";

import { revalidatePath } from "next/cache";

import { can, getCurrentUser } from "@/lib/auth/session";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const UNIQUE = "23505";
const FK_VIOLATION = "23503";
const PAGE = "/app/settings/incentives";

async function requireWageMaster() {
  const user = await getCurrentUser();
  if (!user || !can(user, "settings.wage.manage")) return null;
  return user;
}

function readName(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  return name.length >= 2 && name.length <= 60 ? name : null;
}

export async function createIncentiveTypeAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireWageMaster();
  if (!user) return { ok: false, error: "You do not have permission to manage incentive types." };
  const name = readName(formData);
  if (!name) {
    return { ok: false, error: "Check the name.", fields: { name: "Name the incentive (2–60 characters)." }, values: { name: String(formData.get("name") ?? "") } };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("incentive_types")
    .insert({ entity_id: user.entity.id, name, created_by_user_id: user.userId });
  if (error) {
    return error.code === UNIQUE
      ? { ok: false, error: "Check the name.", fields: { name: `“${name}” already exists.` }, values: { name } }
      : { ok: false, error: `Could not add it: ${error.message}` };
  }
  revalidatePath(PAGE);
  return { ok: true, message: `Added ${name}. Payroll staff can now pick it when finalising a month.` };
}

export async function renameIncentiveTypeAction(id: string, _p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireWageMaster();
  if (!user) return { ok: false, error: "You do not have permission to manage incentive types." };
  const name = readName(formData);
  if (!name) return { ok: false, error: "Name the incentive (2–60 characters).", values: { name: String(formData.get("name") ?? "") } };
  const supabase = await createClient();
  const { error } = await supabase.from("incentive_types").update({ name }).eq("id", id);
  if (error) {
    return { ok: false, error: error.code === UNIQUE ? `“${name}” already exists.` : `Could not rename it: ${error.message}`, values: { name } };
  }
  revalidatePath(PAGE);
  return { ok: true, message: "Renamed. Months already entered keep the name they were entered under." };
}

export async function setIncentiveTypeActiveAction(id: string, active: boolean): Promise<{ ok: boolean; error?: string }> {
  const user = await requireWageMaster();
  if (!user) return { ok: false, error: "You do not have permission to manage incentive types." };
  const supabase = await createClient();
  const { error } = await supabase.from("incentive_types").update({ is_active: active }).eq("id", id);
  revalidatePath(PAGE);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Only a type never used on a payroll run can be deleted; history must survive. */
export async function deleteIncentiveTypeAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireWageMaster();
  if (!user) return { ok: false, error: "You do not have permission to manage incentive types." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("incentive_types").delete().eq("id", id).select("id");
  if (error) {
    return error.code === FK_VIOLATION
      ? { ok: false, error: "This incentive has been paid on a payroll run, so it can't be deleted. Archive it instead." }
      : { ok: false, error: `Could not delete it: ${error.message}` };
  }
  if (!data?.length) return { ok: false, error: "That incentive no longer exists or you can't delete it." };
  revalidatePath(PAGE);
  return { ok: true };
}
