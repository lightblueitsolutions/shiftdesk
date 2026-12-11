"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { addDays, formatDay, isIsoDate, weekStartOf, shiftMinutes, WEEKDAYS } from "@/lib/dates";
import { notifySchedulePublished, notifyShiftChanged, notifyShiftRemoved } from "@/lib/email/notify";
import { formValues, type FormState } from "@/lib/forms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { sourceWeekLeaveDays } from "@/lib/schedule/warnings";
import { record } from "@/lib/timesheets/record";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

async function requireUser(permission: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, permission)) redirect("/app/schedule?notice=" + encodeURIComponent("You do not have permission to do that."));
  return user;
}

/** Only ever return to a schedule URL, never wherever a crafted form points. */
function backTo(formData: FormData, notice?: string): string {
  const raw = String(formData.get("returnTo") ?? "");
  const base = raw.startsWith("/app/schedule") && !raw.startsWith("//") ? raw : "/app/schedule";
  if (!notice) return base;
  const url = new URL(base, "http://x");
  url.searchParams.set("notice", notice);
  return url.pathname + url.search;
}

function explainDbError(error: { code?: string; message: string }): string {
  if (error.code === "23P01") {
    return "This overlaps another shift of the same doctor, possibly at another branch.";
  }
  if (error.code === "22023") return error.message;
  return error.message;
}

/* ------------------------------------------------------------------ */
/* Weekly template                                                     */
/* ------------------------------------------------------------------ */

export async function saveTemplateAction(
  doctorId: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser("schedule.manage");
  const supabase = await createClient();

  const { data: doctor } = await supabase
    .from("doctors")
    .select("id, full_name, home_branch_id, doctor_branches(branch_id)")
    .eq("id", doctorId)
    .maybeSingle();
  if (!doctor) return { ok: false, error: "That doctor no longer exists." };
  const allowed = new Set((doctor.doctor_branches ?? []).map((b) => b.branch_id));

  const { data: branchRules } = await supabase
    .from("branches")
    .select("id, short_name, max_hours_per_day, min_weekly_off_days")
    .in("id", [...allowed]);
  const rules = new Map((branchRules ?? []).map((b) => [b.id, b]));

  const fields: Record<string, string> = {};
  const days = WEEKDAYS.map((_, dow) => {
    const off = formData.get(`d${dow}_off`) === "on";
    const branchId = String(formData.get(`d${dow}_branch`) ?? "");
    const start = String(formData.get(`d${dow}_start`) ?? "");
    const end = String(formData.get(`d${dow}_end`) ?? "");
    if (off) return { day_of_week: dow, is_weekly_off: true, branch_id: null, start_time: null, end_time: null };

    if (!allowed.has(branchId)) fields[`d${dow}_branch`] = "Choose one of the doctor's branches.";
    if (!TIME.test(start)) fields[`d${dow}_start`] = "Enter a start time.";
    if (!TIME.test(end)) fields[`d${dow}_end`] = "Enter an end time.";
    else if (start === end) fields[`d${dow}_end`] = "End must differ from start.";
    const rule = rules.get(branchId);
    if (rule?.max_hours_per_day && TIME.test(start) && TIME.test(end) && shiftMinutes(start, end) > rule.max_hours_per_day * 60) {
      fields[`d${dow}_end`] = `${rule.short_name} allows at most ${rule.max_hours_per_day} hours a day.`;
    }
    return { day_of_week: dow, is_weekly_off: false, branch_id: branchId, start_time: start, end_time: end };
  });

  const offs = days.filter((d) => d.is_weekly_off).length;
  const home = doctor.home_branch_id ? rules.get(doctor.home_branch_id) : undefined;
  if (home && offs < home.min_weekly_off_days) {
    return {
      ok: false,
      error: `${home.short_name} requires at least ${home.min_weekly_off_days} weekly off day${home.min_weekly_off_days === 1 ? "" : "s"}.`,
      fields,
      values: formValues(formData),
    };
  }
  if (Object.keys(fields).length) {
    return { ok: false, error: "Check the highlighted days.", fields, values: formValues(formData) };
  }

  const { data: template, error } = await supabase
    .from("shift_templates")
    .upsert(
      { entity_id: user.entity.id, doctor_id: doctorId, is_active: formData.get("isActive") === "on", cycle_weeks: 1, cycle_anchor: null },
      { onConflict: "doctor_id" },
    )
    .select("id")
    .single();
  if (error || !template) {
    return { ok: false, error: `Could not save the template: ${error?.message ?? "unknown error"}`, values: formValues(formData) };
  }

  const { error: dayError } = await supabase
    .from("shift_template_days")
    .upsert(
      days.map((d) => ({ ...d, entity_id: user.entity.id, template_id: template.id, week_index: 0 })),
      { onConflict: "template_id,week_index,day_of_week" },
    );
  if (dayError) {
    return { ok: false, error: `Could not save the days: ${dayError.message}`, values: formValues(formData) };
  }
  // A hand-edited weekly template is a plain one-week pattern: drop any rotation weeks.
  await supabase.from("shift_template_days").delete().eq("template_id", template.id).gt("week_index", 0);

  revalidatePath("/app/schedule", "layout");
  redirect(backTo(formData, `Saved the weekly template for ${doctor.full_name}. Generate the roster to apply it.`));
}

/* ------------------------------------------------------------------ */
/* Week-level actions                                                  */
/* ------------------------------------------------------------------ */

function weekFrom(formData: FormData): string {
  const raw = String(formData.get("week") ?? "");
  if (!isIsoDate(raw)) throw new Error("Missing week");
  return weekStartOf(raw);
}

export async function generateAction(formData: FormData) {
  await requireUser("schedule.manage");
  const monday = weekFrom(formData);
  let from = monday;
  let to = addDays(monday, 6);
  if (formData.get("scope") === "month") {
    // The month the week mostly falls in: the one holding its Wednesday.
    const thursday = addDays(monday, 3);
    from = `${thursday.slice(0, 7)}-01`;
    const next = new Date(`${from}T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    to = addDays(next.toISOString().slice(0, 10), -1);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_shifts", { p_from: from, p_to: to });
  revalidatePath("/app/schedule", "layout");
  redirect(
    backTo(
      formData,
      error
        ? `Could not generate: ${explainDbError(error)}`
        : data
          ? `Added ${data} draft shift${data === 1 ? "" : "s"} from the weekly templates. Review, then publish.`
          : "Nothing to add: every day already has a shift, or no doctor has a weekly template yet.",
    ),
  );
}

export async function copyPreviousWeekAction(formData: FormData) {
  await requireUser("schedule.manage");
  const monday = weekFrom(formData);
  const supabase = await createClient();
  const [{ data, error }, leaveDays] = await Promise.all([
    supabase.rpc("copy_week", {
      p_source_monday: addDays(monday, -7),
      p_target_monday: monday,
    }),
    sourceWeekLeaveDays(monday, null),
  ]);
  revalidatePath("/app/schedule", "layout");
  // Leave isn't copied, so those days arrive empty: say so instead of
  // leaving a silent gap in the roster (Demo audit B-11).
  const gap = leaveDays
    ? ` ${leaveDays} day${leaveDays === 1 ? " was" : "s were"} leave last week and ${leaveDays === 1 ? "is" : "are"} left empty: roster cover.`
    : "";
  redirect(
    backTo(
      formData,
      error
        ? `Could not copy: ${explainDbError(error)}`
        : data
          ? `Copied ${data} entr${data === 1 ? "y" : "ies"} (shifts and days off) from ${formatDay(addDays(monday, -7))} – ${formatDay(addDays(monday, -1))} as drafts. Review the warnings, then publish.${gap}`
          : "Nothing to copy: last week is empty, or these days already have shifts.",
    ),
  );
}

export async function publishWeekAction(formData: FormData) {
  await requireUser("schedule.publish");
  const monday = weekFrom(formData);
  const branchId = String(formData.get("branch") ?? "");
  const supabase = await createClient();

  let query = supabase
    .from("shifts")
    .update({ publish_status: "published", published_at: new Date().toISOString() })
    .eq("publish_status", "draft")
    .gte("shift_date", monday)
    .lte("shift_date", addDays(monday, 6));
  if (branchId) query = query.or(`branch_id.eq.${branchId},branch_id.is.null`);
  const { data, error } = await query.select("id, doctor_id");

  if (!error && data?.length) {
    await notifySchedulePublished(data.map((s) => s.doctor_id));
  }

  revalidatePath("/app/schedule", "layout");
  redirect(
    backTo(
      formData,
      error
        ? `Could not publish: ${error.message}`
        : `Published ${data?.length ?? 0} shift${data?.length === 1 ? "" : "s"}.`,
    ),
  );
}

/* ------------------------------------------------------------------ */
/* A single doctor-day                                                 */
/* ------------------------------------------------------------------ */

type Stamp = { start: number; end: number };

function stamp(date: string, start: string, end: string): Stamp {
  const s = Date.parse(`${date}T${start}:00Z`);
  return { start: s, end: s + shiftMinutes(start, end) * 60_000 };
}

type AssignOutcome =
  | { ok: true; id: string }
  | { ok: false; error: string; fields?: Record<string, string>; confirm?: "same-shift" };

const PUBLISHED_EDIT_DENIED =
  "Editing a published shift needs the \"Edit a published shift\" role access. Ask your administrator to grant it, or restore this from draft if it hasn't been published yet.";

/**
 * Whether `user` may change or remove a shift that is *already* published,
 * for the doctor it belongs to. Mirrors the doctors.manage/doctors.manage_
 * oncall split: the full grant covers every doctor, the scoped one only
 * on-call doctors. Reads the doctor's category on the admin client, tenant-
 * scoped by hand, since a scheduler holding only schedule.manage may not
 * also hold doctors.view (same reasoning as removeShift's attendance read).
 */
async function canEditPublishedShift(user: CurrentUser, doctorId: string): Promise<boolean> {
  if (can(user, "schedule.edit_published")) return true;
  if (!can(user, "schedule.edit_published_oncall")) return false;
  const admin = createAdminClient();
  const { data } = await admin.from("doctors").select("category_code").eq("id", doctorId).eq("entity_id", user.entity.id).maybeSingle();
  return data?.category_code === "on_call";
}

const HAS_CHECKIN =
  "This shift has a recorded check-in. Correct or remove the attendance first, then change the shift.";

/**
 * The shift's attendance, read on the admin client and tenant-scoped by
 * hand: a scheduler may not hold timesheets.view, and that must never make
 * the check silently pass as "nothing recorded" (BUG-05).
 */
async function attendanceOf(user: CurrentUser, shiftId: string) {
  const { data } = await createAdminClient()
    .from("attendance_records")
    .select("actual_in_at, actual_out_at, status, checkin_mode_used, backdated")
    .eq("entity_id", user.entity.id)
    .eq("shift_id", shiftId)
    .maybeSingle();
  return data?.actual_in_at ? data : null;
}

/**
 * The checks and the write for one working doctor-day: the single place that
 * knows about branch hours, the "already scheduled" confirm, and the
 * overlap/rest guard. Both the shift-editor form and the schedule board's
 * drag-and-drop assign call this, so neither can drift from the other.
 */
async function assignWorkingShift(input: {
  user: CurrentUser;
  doctorId: string;
  doctorBranchIds: string[];
  date: string;
  branchId: string;
  start: string;
  end: string;
  shiftId: string | null;
  confirmSame: boolean;
  note?: string | null;
}): Promise<AssignOutcome> {
  const { user, doctorId, doctorBranchIds, date, branchId, start, end, shiftId, confirmSame, note } = input;
  const fields: Record<string, string> = {};
  if (!doctorBranchIds.includes(branchId)) fields.branchId = "Choose one of the doctor's branches.";
  if (!TIME.test(start)) fields.start = "Enter a start time.";
  if (!TIME.test(end)) fields.end = "Enter an end time.";
  else if (start === end) fields.end = "End must differ from start.";
  if (Object.keys(fields).length) return { ok: false, error: "Check the highlighted fields.", fields };

  const supabase = await createClient();
  const { data: branch } = await supabase
    .from("branches")
    .select("short_name, max_hours_per_day, min_rest_minutes, is_active")
    .eq("id", branchId)
    .maybeSingle();
  if (!branch?.is_active) return { ok: false, error: "That branch is inactive.", fields: { branchId: "Choose an active branch." } };
  if (branch.max_hours_per_day && shiftMinutes(start, end) > branch.max_hours_per_day * 60) {
    return { ok: false, error: `${branch.short_name} allows at most ${branch.max_hours_per_day} hours a day.`, fields: { end: "Too long." } };
  }

  // The exact same timing at the same branch already has a doctor: allowed,
  // but only once the scheduler confirms it is intended.
  if (!confirmSame) {
    const { data: same } = await supabase
      .from("shifts")
      .select("id, doctors(full_name)")
      .eq("branch_id", branchId)
      .eq("shift_date", date)
      .eq("day_type", "working")
      .eq("start_time", start)
      .eq("end_time", end);
    const others = (same ?? []).filter((x) => x.id !== shiftId);
    if (others.length) {
      const names = others.map((x) => x.doctors?.full_name ?? "A doctor").join(", ");
      return {
        ok: false,
        error: `${names} ${others.length === 1 ? "is" : "are"} already scheduled for this exact shift (${start}–${end}) at ${branch.short_name} on this day. Are you sure you want to proceed?`,
        confirm: "same-shift",
      };
    }
  }

  // Rest between shifts, checked against the doctor's shifts either side.
  const mine = stamp(date, start, end);
  const { data: nearby } = await supabase
    .from("shifts")
    .select("id, shift_date, start_time, end_time")
    .eq("doctor_id", doctorId)
    .eq("day_type", "working")
    .gte("shift_date", addDays(date, -1))
    .lte("shift_date", addDays(date, 1));
  for (const other of nearby ?? []) {
    if (other.id === shiftId || !other.start_time || !other.end_time) continue;
    const o = stamp(other.shift_date, other.start_time.slice(0, 5), other.end_time.slice(0, 5));
    if (o.start < mine.end && mine.start < o.end) {
      return { ok: false, error: "This overlaps another shift of the same doctor, possibly at another branch." };
    }
    const gap = (o.end <= mine.start ? mine.start - o.end : o.start - mine.end) / 60_000;
    if (branch.min_rest_minutes && gap < branch.min_rest_minutes) {
      return {
        ok: false,
        error: `${branch.short_name} requires ${branch.min_rest_minutes} minutes of rest between shifts; this leaves ${Math.round(gap)}.`,
      };
    }
  }

  const row = {
    branch_id: branchId,
    start_time: start,
    end_time: end,
    day_type: "working" as const,
    note: note ?? null,
    publish_status: "draft" as const,
    published_at: null,
  };

  if (shiftId) {
    const { data: existing } = await supabase
      .from("shifts")
      .select("source, publish_status, doctor_id, branch_id, shift_date, start_time, end_time")
      .eq("id", shiftId)
      .maybeSingle();
    if (!existing) return { ok: false, error: "That shift no longer exists." };
    const wasPublished = existing.publish_status === "published";
    if (wasPublished && !(await canEditPublishedShift(user, existing.doctor_id))) {
      return { ok: false, error: PUBLISHED_EDIT_DENIED };
    }
    // BUG-05: a worked shift may change its times, never its branch.
    const worked = await attendanceOf(user, shiftId);
    if (worked && existing.branch_id !== branchId) return { ok: false, error: HAS_CHECKIN };
    const { error } = await supabase
      .from("shifts")
      .update({ ...row, source: existing.source === "template" ? "override" : existing.source })
      .eq("id", shiftId);
    if (error) return { ok: false, error: `Could not save: ${explainDbError(error)}` };
    if (worked) {
      // Same actual times, measured against the new schedule: late, regular
      // and OT minutes follow the edit instead of keeping the old shift's.
      const recomputeError = await record(user, shiftId, {
        actualIn: new Date(worked.actual_in_at!),
        actualOut: worked.actual_out_at ? new Date(worked.actual_out_at) : null,
        status: worked.status === "regularised" ? "regularised" : "present",
        mode: worked.checkin_mode_used,
        backdated: worked.backdated,
        reason: "Shift times changed",
        system: true,
      });
      if (recomputeError) {
        return { ok: false, error: `The shift was saved, but its attendance could not be recalculated: ${recomputeError}` };
      }
    }
    if (wasPublished) {
      await notifyShiftChanged({
        entityId: user.entity.id,
        doctorId: existing.doctor_id,
        branchId: existing.branch_id,
        date: existing.shift_date,
        start: existing.start_time?.slice(0, 5) ?? null,
        end: existing.end_time?.slice(0, 5) ?? null,
        actorUserId: user.userId,
      });
    }
    return { ok: true, id: shiftId };
  }

  const { data: inserted, error } = await supabase
    .from("shifts")
    .insert({ ...row, entity_id: user.entity.id, doctor_id: doctorId, shift_date: date, source: "one_off", created_by_user_id: user.userId })
    .select("id")
    .single();
  if (error || !inserted) return { ok: false, error: `Could not save: ${explainDbError(error ?? { message: "unknown error" })}` };
  return { ok: true, id: inserted.id };
}

async function requireManageJson(): Promise<{ ok: true; user: CurrentUser } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sign in required." };
  if (!can(user, "schedule.manage")) return { ok: false, error: "You do not have permission to do that." };
  return { ok: true, user };
}

/**
 * Called directly (not via a `<form>`) by the schedule board when a doctor
 * card is dropped, or tapped, onto a day's cell. Returns JSON instead of
 * redirecting, so the board can show an inline error or confirm without
 * navigating away from the week it is looking at.
 */
export async function dropAssignAction(input: {
  doctorId: string;
  date: string;
  branchId: string;
  start: string;
  end: string;
  confirmSame?: boolean;
}): Promise<AssignOutcome> {
  const auth = await requireManageJson();
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!isIsoDate(input.date)) return { ok: false, error: "Invalid date." };
  if (!/^[0-9a-f-]{36}$/i.test(input.doctorId)) return { ok: false, error: "Invalid doctor." };

  const supabase = await createClient();
  const { data: doctor } = await supabase
    .from("doctors")
    .select("id, full_name, is_active, doctor_branches(branch_id)")
    .eq("id", input.doctorId)
    .maybeSingle();
  if (!doctor) return { ok: false, error: "That doctor no longer exists." };
  if (!doctor.is_active) return { ok: false, error: "This doctor is inactive and cannot be rostered." };

  return assignWorkingShift({
    user: auth.user,
    doctorId: input.doctorId,
    doctorBranchIds: (doctor.doctor_branches ?? []).map((b) => b.branch_id),
    date: input.date,
    branchId: input.branchId,
    start: input.start,
    end: input.end,
    shiftId: null,
    confirmSame: !!input.confirmSame,
  }).then((r) => {
    if (r.ok) revalidatePath("/app/schedule", "layout");
    return r;
  });
}

export async function saveShiftAction(
  shiftId: string | null,
  boundDoctorId: string | null,
  boundDate: string | null,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await requireUser("schedule.manage");
  // The "Add shift" screen picks the doctor and date on the form itself.
  const doctorId = boundDoctorId ?? String(formData.get("doctorId") ?? "");
  const date = boundDate ?? String(formData.get("date") ?? "");
  const fail = (error: string, fields?: Record<string, string>): FormState => ({
    ok: false,
    error,
    fields,
    values: formValues(formData),
  });
  if (!isIsoDate(date)) return fail("Choose a date.", { date: "Choose a date." });
  if (!/^[0-9a-f-]{36}$/i.test(doctorId)) return fail("Choose a doctor.", { doctorId: "Choose a doctor." });

  const dayType = String(formData.get("dayType") ?? "working");
  if (!["working", "off_day", "weekly_off"].includes(dayType)) return fail("Choose what this day is.");
  const working = dayType === "working";
  const branchId = String(formData.get("branchId") ?? "");
  const start = String(formData.get("start") ?? "");
  const end = String(formData.get("end") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 300) || null;

  const supabase = await createClient();
  const { data: doctor } = await supabase
    .from("doctors")
    .select("id, is_active, doctor_branches(branch_id)")
    .eq("id", doctorId)
    .maybeSingle();
  if (!doctor) return fail("That doctor no longer exists.");
  if (!doctor.is_active) return fail("This doctor is inactive and cannot be rostered.");

  if (working) {
    const result = await assignWorkingShift({
      user,
      doctorId,
      doctorBranchIds: (doctor.doctor_branches ?? []).map((b) => b.branch_id),
      date,
      branchId,
      start,
      end,
      shiftId,
      confirmSame: formData.get("confirmSame") === "1",
      note,
    });
    if (!result.ok) {
      return { ok: false, error: result.error, fields: result.fields, values: formValues(formData), confirm: result.confirm } as FormState;
    }
    revalidatePath("/app/schedule", "layout");
    redirect(backTo(formData, "Saved as a draft. Publish the week when it is ready."));
  }

  const row = {
    branch_id: null,
    start_time: null,
    end_time: null,
    day_type: dayType as "off_day" | "weekly_off",
    note,
    // Any edit goes back to draft until the week is published again.
    publish_status: "draft" as const,
    published_at: null,
  };

  let error;
  if (shiftId) {
    const { data: existing } = await supabase
      .from("shifts")
      .select("source, publish_status, doctor_id, branch_id, shift_date, start_time, end_time")
      .eq("id", shiftId)
      .maybeSingle();
    if (!existing) return fail("That shift no longer exists.");
    const wasPublished = existing.publish_status === "published";
    if (wasPublished && !(await canEditPublishedShift(user, existing.doctor_id))) {
      return fail(PUBLISHED_EDIT_DENIED);
    }
    // BUG-05: a worked day can't become an off day — its hours would drop out of pay.
    if (await attendanceOf(user, shiftId)) return fail(HAS_CHECKIN);
    ({ error } = await supabase
      .from("shifts")
      .update({ ...row, source: existing.source === "template" ? "override" : existing.source })
      .eq("id", shiftId));
    if (!error && wasPublished) {
      await notifyShiftChanged({
        entityId: user.entity.id,
        doctorId: existing.doctor_id,
        branchId: existing.branch_id,
        date: existing.shift_date,
        start: existing.start_time?.slice(0, 5) ?? null,
        end: existing.end_time?.slice(0, 5) ?? null,
        actorUserId: user.userId,
      });
    }
  } else {
    ({ error } = await supabase.from("shifts").insert({
      ...row,
      entity_id: user.entity.id,
      doctor_id: doctorId,
      shift_date: date,
      source: "one_off",
      created_by_user_id: user.userId,
    }));
  }
  if (error) return fail(`Could not save: ${explainDbError(error)}`);

  revalidatePath("/app/schedule", "layout");
  redirect(backTo(formData, "Saved as a draft. Publish the week when it is ready."));
}

type RemoveOutcome = { ok: true } | { ok: false; error: string };

/**
 * Withdraws any swap request, open offer or offer claim still live against a
 * shift, so a delete never leaves one orphaned by the FK's ON DELETE CASCADE
 * silently erasing it with no trace and no one told.
 *
 * Runs on the admin client, tenant-scoped by hand with `entityId` on every
 * query: the RLS update policies on these three tables gate on
 * `requests.manage`, which a scheduler who only holds `schedule.manage`
 * (the permission this whole flow is gated on) may not have, and this
 * cleanup must not silently no-op just because of that mismatch.
 */
async function withdrawOpenRequestsForShift(entityId: string, shiftId: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("shift_swap_requests")
    .update({ status: "withdrawn" })
    .eq("entity_id", entityId)
    .or(`requester_shift_id.eq.${shiftId},counterparty_shift_id.eq.${shiftId}`)
    .in("status", ["pending_counterparty", "pending_approver"]);

  const { data: offers } = await admin
    .from("shift_offers")
    .update({ status: "withdrawn" })
    .eq("entity_id", entityId)
    .eq("shift_id", shiftId)
    .in("status", ["open", "claimed"])
    .select("id");
  if (offers?.length) {
    await admin
      .from("shift_offer_claims")
      .update({ status: "withdrawn" })
      .eq("entity_id", entityId)
      .in(
        "offer_id",
        offers.map((o) => o.id),
      )
      .eq("status", "pending");
  }
}

/**
 * The one place that actually removes a doctor from a shift. A draft is
 * never visible to the doctor, so it comes off unconditionally; a published
 * shift only comes off at all when the organisation has turned that on
 * (Settings > Organisation), and never when it already has a real check-in
 * recorded, since that would silently erase attendance and wage data.
 *
 * The published-shift guard reads use the admin client, tenant-scoped by
 * hand: a scheduler may not hold read permission on attendance_records, and
 * that must never make the attendance check silently pass as "nothing found".
 */
async function removeShift(user: CurrentUser, shiftId: string): Promise<RemoveOutcome> {
  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: shift } = await supabase
    .from("shifts")
    .select("id, doctor_id, branch_id, shift_date, start_time, end_time, publish_status")
    .eq("id", shiftId)
    .maybeSingle();
  if (!shift) return { ok: false, error: "That shift no longer exists." };

  const published = shift.publish_status === "published";
  if (published) {
    if (!(await canEditPublishedShift(user, shift.doctor_id))) {
      return { ok: false, error: PUBLISHED_EDIT_DENIED };
    }
    const { data: entity } = await admin
      .from("entities")
      .select("allow_delete_published_shifts")
      .eq("id", user.entity.id)
      .maybeSingle();
    if (!entity?.allow_delete_published_shifts) {
      return {
        ok: false,
        error: "Deleting a published shift is turned off for this organisation. Turn it on in Settings > Organisation, or remove it while it is still a draft.",
      };
    }
  }

  // Draft or published (BUG-05): a doctor can self check-in to a draft shift,
  // and deleting it would cascade the attendance away with it.
  if (await attendanceOf(user, shiftId)) {
    return { ok: false, error: "This shift already has a recorded check-in. Remove the attendance record first, or correct it instead of deleting the shift." };
  }

  await withdrawOpenRequestsForShift(user.entity.id, shiftId);

  const { error } = await supabase.from("shifts").delete().eq("id", shiftId);
  if (error) return { ok: false, error: `Could not remove: ${error.message}` };

  if (published) {
    await notifyShiftRemoved({
      entityId: user.entity.id,
      doctorId: shift.doctor_id,
      branchId: shift.branch_id,
      date: shift.shift_date,
      start: shift.start_time,
      end: shift.end_time,
      actorUserId: user.userId,
    });
  }
  return { ok: true };
}

export async function deleteShiftAction(shiftId: string, formData: FormData) {
  const user = await requireUser("schedule.manage");
  const result = await removeShift(user, shiftId);
  revalidatePath("/app/schedule", "layout");
  redirect(backTo(formData, result.ok ? "Removed the shift." : `${result.error}`));
}

/**
 * Called directly (not via a `<form>`) by the schedule board, the old table
 * view and the day-detail dialog, so a shift can be removed instantly from
 * wherever it is shown without navigating to the shift editor.
 */
export async function removeShiftAction(shiftId: string): Promise<RemoveOutcome> {
  const auth = await requireManageJson();
  if (!auth.ok) return { ok: false, error: auth.error };
  if (!/^[0-9a-f-]{36}$/i.test(shiftId)) return { ok: false, error: "Invalid shift." };
  const result = await removeShift(auth.user, shiftId);
  if (result.ok) revalidatePath("/app/schedule", "layout");
  return result;
}

/** Publishes one shift ahead of its week, and tells that doctor. */
export async function publishShiftAction(shiftId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user || !can(user, "schedule.publish")) return { ok: false, error: "You do not have permission to publish shifts." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("shifts")
    .update({ publish_status: "published", published_at: new Date().toISOString() })
    .eq("id", shiftId)
    .select("doctor_id");
  if (error) return { ok: false, error: `Could not publish: ${error.message}` };
  if (!data?.length) return { ok: false, error: "That shift no longer exists." };
  await notifySchedulePublished([data[0].doctor_id]);
  revalidatePath("/app/schedule", "layout");
  return { ok: true };
}
