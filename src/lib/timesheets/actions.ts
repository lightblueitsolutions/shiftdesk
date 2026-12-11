"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { addDays, shiftHasEnded, todayIn, zonedInstant } from "@/lib/dates";
import type { FormState } from "@/lib/forms";
import { getAttendanceEntryLimits, getCheckinOverdueHours } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";

import { anchorTypedPair, scheduledWindow } from "./anchor";
import { record } from "./record";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function requireManager(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "timesheets.manage")) redirect("/app/timesheets");
  return user;
}

/** Reaching the typed-time form at all needs one of the three counter permissions; which one it must actually be is decided once we know whether an entry already exists. */
async function requireCounterAccess(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "timesheets.manage") && !can(user, "timesheets.backdate") && !can(user, "timesheets.edit")) {
    redirect("/app/timesheets");
  }
  return user;
}

function backTo(formData: FormData, notice: string, previewShiftId?: string): string {
  const raw = String(formData.get("returnTo") ?? "");
  const allowed = raw === "/app" || raw.startsWith("/app/timesheets") || raw.startsWith("/app/time-clock");
  const base = allowed && !raw.startsWith("//") ? raw : "/app/timesheets";
  const url = new URL(base, "http://x");
  url.searchParams.set("notice", notice);
  // Opens the pay pop-up (src/components/shift-pay-preview.tsx) on whichever
  // page this redirect lands on. Only attached once a check-out is on
  // record and the actor may see it — the component re-checks the
  // permission itself anyway.
  if (previewShiftId) url.searchParams.set("payPreview", previewShiftId);
  return url.pathname + url.search;
}

/** Ibrahim, 10 Dec 2026: the pay pop-up is on-call doctors only, and only once a check-out is on record. */
function previewFor(
  shiftId: string,
  hasCheckout: boolean,
  categoryCode: string | null | undefined,
  error: string | null,
  user: CurrentUser,
): string | undefined {
  if (error || !hasCheckout || categoryCode !== "on_call") return undefined;
  if (!can(user, "wage.view_shift_pay") && !can(user, "wage.view") && !can(user, "wage.manage")) return undefined;
  return shiftId;
}

/** A typed check-in further than this from the scheduled start needs a second save to confirm. */
const FAR_FROM_START_MS = 6 * 3600_000;

export async function checkInAction(shiftId: string, formData: FormData) {
  const user = await requireManager();
  const supabase = await createClient();
  // Same guard as the doctor's own check-in: one open shift at a time. The
  // counter used to be the way round it, which is how a forgotten checkout
  // turned into a 24-hour record (Demo audit B-04).
  const { data: shift } = await supabase
    .from("shifts")
    .select("doctor_id, shift_date, start_time, end_time")
    .eq("id", shiftId)
    .maybeSingle();
  // A shift that has ended with no check-in is missed (Demo audit B-06: the
  // counter could still check a doctor in 6.5 h after the shift ended).
  if (shift?.start_time && shift.end_time && shiftHasEnded(shift.shift_date, shift.start_time, shift.end_time, user.entity.timezone)) {
    redirect(backTo(formData, "This shift has already ended. Enter the times worked with Correct, or have the doctor regularise it."));
  }
  // Past the tenant's check-in window (Ibrahim, 10 Dec 2026: e.g. a 7:30
  // scheduled start with a 120-minute window closes the quick button at
  // 9:30), "now" is no longer the right time to record — type the real one.
  if (shift?.start_time) {
    const { checkinWindowMinutes } = await getAttendanceEntryLimits(user.entity.id);
    const scheduledStart = zonedInstant(shift.shift_date, shift.start_time, user.entity.timezone);
    if (Date.now() > scheduledStart.getTime() + checkinWindowMinutes * 60_000) {
      redirect(
        backTo(
          formData,
          `More than ${checkinWindowMinutes} minutes after the scheduled start. Use "Enter time" to type the actual check-in time instead.`,
        ),
      );
    }
  }
  if (shift) {
    const { data: open } = await supabase
      .from("attendance_records")
      .select("shift_id, work_date")
      .eq("doctor_id", shift.doctor_id)
      .not("actual_in_at", "is", null)
      .is("actual_out_at", null)
      .neq("shift_id", shiftId)
      .limit(1)
      .maybeSingle();
    if (open) {
      redirect(
        backTo(
          formData,
          `This doctor is still checked in from ${open.work_date}. Correct that shift's check-out time first (Timesheets → Correct), then check in.`,
        ),
      );
    }
  }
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
    .select("actual_in_at, doctors(category_code)")
    .eq("shift_id", shiftId)
    .maybeSingle();
  if (!existing?.actual_in_at) redirect(backTo(formData, "Check the doctor in first."));
  // A checkout pressed long after the shift is almost always a forgotten one:
  // "now" would credit every hour in between as overtime (Demo audit B-04,
  // 13 h of OT on one record). Past the org's threshold the counter must enter
  // the real time through Correct instead. Auto-checkout is deliberately not
  // built (Ibrahim deferred it on 24 Nov 2026).
  const limitHours = await getCheckinOverdueHours(user.entity.id);
  const openHours = (Date.now() - new Date(existing.actual_in_at).getTime()) / 3_600_000;
  if (openHours > limitHours) {
    redirect(
      backTo(
        formData,
        `Checked in ${Math.floor(openHours)} h ago, over the ${limitHours} h limit. Use Correct to enter the real check-out time, so unworked hours aren't paid as overtime.`,
      ),
    );
  }
  const error = await record(user, shiftId, { actualIn: new Date(existing.actual_in_at), actualOut: new Date() });
  revalidatePath("/app/timesheets", "layout");
  revalidatePath("/app/time-clock");
  revalidatePath("/app");
  const preview = previewFor(shiftId, true, existing.doctors?.category_code, error, user);
  redirect(backTo(formData, error ? `Could not check out: ${error}` : "Checked out.", preview));
}

/**
 * The typed-time entry/correction form: a fresh "Enter time" entry (no
 * actual times on record yet) or a change to one that already has them, or
 * marking the shift missed. Every save here is "backdated" in the sense
 * that mattes for the audit trail — it was typed, not captured live —
 * whether or not the date happens to be today.
 */
export async function correctAttendanceAction(
  shiftId: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await requireCounterAccess();
  const tz = user.entity.timezone;
  const supabase = await createClient();

  // The date is the shift's own, read here — never one the browser sends
  // (BUG-13: a client-bound date let an old shift dodge backdate_max_days
  // and anchored the typed times on the wrong day).
  const { data: shift } = await supabase
    .from("shifts")
    .select("doctor_id, shift_date, start_time, end_time, day_type, doctors(category_code)")
    .eq("id", shiftId)
    .eq("entity_id", user.entity.id)
    .maybeSingle();
  if (!shift) return { ok: false, error: "That shift no longer exists." };
  if (shift.day_type !== "working" || !shift.start_time || !shift.end_time) {
    return { ok: false, error: "That shift is not a working shift." };
  }
  const date = shift.shift_date;

  const { data: existing } = await supabase
    .from("attendance_records")
    .select("actual_in_at, actual_out_at")
    .eq("shift_id", shiftId)
    .eq("entity_id", user.entity.id)
    .maybeSingle();
  const existingIn = existing?.actual_in_at ? new Date(existing.actual_in_at).getTime() : null;
  const existingOut = existing?.actual_out_at ? new Date(existing.actual_out_at).getTime() : null;

  const { backdateMaxDays } = await getAttendanceEntryLimits(user.entity.id);
  const earliestAllowed = addDays(todayIn(tz), -backdateMaxDays);
  if (date < earliestAllowed) {
    return {
      ok: false,
      error: `This organisation allows typed entries up to ${backdateMaxDays} day${backdateMaxDays === 1 ? "" : "s"} back. An admin can raise the limit in Settings > Organisation.`,
    };
  }

  const reason = String(formData.get("reason") ?? "").trim();
  let previewShiftId: string | undefined;

  if (formData.get("intent") === "missed") {
    // Clearing a value that was already on record is a change; a shift
    // with nothing recorded yet was never going to need timesheets.edit.
    const changesRecordedValue = existingIn !== null || existingOut !== null;
    if (!can(user, "timesheets.manage") && !can(user, changesRecordedValue ? "timesheets.edit" : "timesheets.backdate")) {
      return { ok: false, error: "You do not have permission to change a check-in/out already on record." };
    }
    if (changesRecordedValue && !reason) {
      return { ok: false, error: "Enter a reason for this change.", fields: { reason: "Required when changing a recorded entry." } };
    }
    const error = await record(user, shiftId, {
      actualIn: null,
      actualOut: null,
      status: "missed",
      backdated: true,
      reason: reason || null,
    });
    if (error) return { ok: false, error: `Could not save: ${error}` };
  } else {
    // BUG-06: each typed time goes on the calendar day nearest its scheduled
    // instant, so an after-midnight arrival on an overnight shift is late,
    // not a full day early (which paid ₹0).
    const inRaw = String(formData.get("actualIn") ?? "").trim();
    const outRaw = String(formData.get("actualOut") ?? "").trim();
    const anchored = anchorTypedPair(
      TIME.test(inRaw) ? inRaw : null,
      TIME.test(outRaw) ? outRaw : null,
      { shiftDate: date, start: shift.start_time, end: shift.end_time },
      tz,
    );
    const actualIn: Date | null | "invalid" = inRaw && !TIME.test(inRaw) ? "invalid" : anchored.actualIn;
    const actualOut: Date | null | "invalid" = outRaw && !TIME.test(outRaw) ? "invalid" : anchored.actualOut;
    const fields: Record<string, string> = {};
    if (actualIn === "invalid") fields.actualIn = "Enter a time.";
    if (actualOut === "invalid") fields.actualOut = "Enter a time.";
    if (actualOut && actualOut !== "invalid" && !actualIn) fields.actualIn = "A check-out needs a check-in.";
    const now = Date.now();
    if (actualIn instanceof Date && actualIn.getTime() > now) fields.actualIn = "Can't be in the future.";
    if (actualOut instanceof Date && actualOut.getTime() > now) fields.actualOut = "Can't be in the future.";

    // Overwriting a value already on record needs timesheets.edit;
    // completing a still-open entry (e.g. typing the check-out after a
    // live check-in) or filling in a blank one needs only timesheets.backdate.
    const changesRecordedValue =
      (existingIn !== null && (!(actualIn instanceof Date) || actualIn.getTime() !== existingIn)) ||
      (existingOut !== null && (!(actualOut instanceof Date) || actualOut.getTime() !== existingOut));
    const neededPermission = changesRecordedValue ? "timesheets.edit" : "timesheets.backdate";
    if (!can(user, "timesheets.manage") && !can(user, neededPermission)) {
      return {
        ok: false,
        error: changesRecordedValue
          ? "You do not have permission to change a check-in/out already on record."
          : "You do not have permission to enter a typed check-in/out time.",
      };
    }
    if (changesRecordedValue && !reason) fields.reason = "Enter a reason for this change.";
    const values: Record<string, string> = {
      actualIn: String(formData.get("actualIn") ?? ""),
      actualOut: String(formData.get("actualOut") ?? ""),
      reason,
    };
    if (Object.keys(fields).length) {
      return { ok: false, error: "Check the highlighted fields.", fields, values };
    }

    // A check-in far from the scheduled start is usually a typo (or the
    // wrong shift). Ask once; the second save goes through.
    const { scheduledIn } = scheduledWindow(date, shift.start_time, shift.end_time, tz);
    if (
      actualIn instanceof Date &&
      Math.abs(actualIn.getTime() - scheduledIn.getTime()) > FAR_FROM_START_MS &&
      formData.get("confirmFar") !== "1"
    ) {
      return {
        ok: false,
        error: "This check-in is more than 6 hours from the scheduled start. Check the time and the shift, then save again to confirm.",
        fields: { actualIn: "More than 6 hours from the scheduled start." },
        values: { ...values, confirmFar: "1" },
      };
    }

    // A doctor can't be checked into two shifts at once (same guard as the
    // live counter check-in, extended to typed times).
    if (actualIn instanceof Date) {
      const { data: others } = await supabase
        .from("attendance_records")
        .select("shift_id, work_date, actual_in_at, actual_out_at")
        .eq("doctor_id", shift.doctor_id)
        .eq("entity_id", user.entity.id)
        .neq("shift_id", shiftId)
        .not("actual_in_at", "is", null);
      const newIn = actualIn.getTime();
      const newOut = actualOut instanceof Date ? actualOut.getTime() : Number.POSITIVE_INFINITY;
      const conflict = (others ?? []).find((o) => {
        const cIn = new Date(o.actual_in_at as string).getTime();
        const cOut = o.actual_out_at ? new Date(o.actual_out_at).getTime() : Number.POSITIVE_INFINITY;
        return newIn < cOut && newOut > cIn;
      });
      if (conflict) {
        return {
          ok: false,
          error: `This doctor already has a check-in on ${conflict.work_date} that overlaps these times. Correct that shift first.`,
          fields: { actualIn: "Overlaps another shift." },
          values,
        };
      }
    }

    const error = await record(user, shiftId, {
      actualIn: actualIn as Date | null,
      actualOut: actualOut as Date | null,
      backdated: true,
      reason: reason || null,
    });
    if (error) return { ok: false, error: `Could not save: ${error}` };
    previewShiftId = previewFor(shiftId, actualOut instanceof Date, shift.doctors?.category_code, null, user);
  }

  revalidatePath("/app/timesheets", "layout");
  redirect(backTo(formData, "Attendance updated.", previewShiftId));
}
