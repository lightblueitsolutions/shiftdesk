"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { addDays, zonedInstant } from "@/lib/dates";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

import { record } from "./record";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function requireManager(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "timesheets.manage")) redirect("/app/timesheets");
  return user;
}

function backTo(formData: FormData, notice: string): string {
  const raw = String(formData.get("returnTo") ?? "");
  const allowed = raw === "/app" || raw.startsWith("/app/timesheets") || raw.startsWith("/app/time-clock");
  const base = allowed && !raw.startsWith("//") ? raw : "/app/timesheets";
  const url = new URL(base, "http://x");
  url.searchParams.set("notice", notice);
  return url.pathname + url.search;
}

/** "HH:MM" on the shift's date, or now when blank. A time before `after` rolls to the next day. */
function readTime(raw: FormDataEntryValue | null, date: string, tz: string, after?: Date | null): Date | null | "invalid" {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (!TIME.test(value)) return "invalid";
  let at = zonedInstant(date, value, tz);
  if (after && at < after) at = zonedInstant(addDays(date, 1), value, tz);
  return at;
}

export async function checkInAction(shiftId: string, formData: FormData) {
  const user = await requireManager();
  const error = await record(user, shiftId, { actualIn: new Date(), actualOut: null });
  revalidatePath("/app/timesheets", "layout");
  revalidatePath("/app/time-clock");
  revalidatePath("/app");
  redirect(backTo(formData, error ? `Could not check in: ${error}` : "Checked in."));
}

export async function checkOutAction(shiftId: string, formData: FormData) {
  const user = await requireManager();
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("attendance_records")
    .select("actual_in_at")
    .eq("shift_id", shiftId)
    .maybeSingle();
  if (!existing?.actual_in_at) redirect(backTo(formData, "Check the doctor in first."));
  const error = await record(user, shiftId, { actualIn: new Date(existing.actual_in_at), actualOut: new Date() });
  revalidatePath("/app/timesheets", "layout");
  revalidatePath("/app/time-clock");
  revalidatePath("/app");
  redirect(backTo(formData, error ? `Could not check out: ${error}` : "Checked out."));
}

/** HR's manual correction of either time, or marking the shift missed. */
export async function correctAttendanceAction(
  shiftId: string,
  date: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await requireManager();
  const tz = user.entity.timezone;

  if (formData.get("intent") === "missed") {
    const error = await record(user, shiftId, { actualIn: null, actualOut: null, status: "missed" });
    if (error) return { ok: false, error: `Could not save: ${error}` };
  } else {
    const actualIn = readTime(formData.get("actualIn"), date, tz);
    const actualOut = readTime(formData.get("actualOut"), date, tz, actualIn instanceof Date ? actualIn : null);
    const fields: Record<string, string> = {};
    if (actualIn === "invalid") fields.actualIn = "Enter a time.";
    if (actualOut === "invalid") fields.actualOut = "Enter a time.";
    if (actualOut && actualOut !== "invalid" && !actualIn) fields.actualIn = "A check-out needs a check-in.";
    if (Object.keys(fields).length) {
      return {
        ok: false,
        error: "Check the highlighted times.",
        fields,
        values: { actualIn: String(formData.get("actualIn") ?? ""), actualOut: String(formData.get("actualOut") ?? "") },
      };
    }
    const error = await record(user, shiftId, {
      actualIn: actualIn as Date | null,
      actualOut: actualOut as Date | null,
    });
    if (error) return { ok: false, error: `Could not save: ${error}` };
  }

  revalidatePath("/app/timesheets", "layout");
  redirect(backTo(formData, "Attendance updated."));
}
