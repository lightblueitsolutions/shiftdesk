"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser } from "@/lib/auth/session";
import { addDays, todayIn } from "@/lib/dates";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { requiredMobile } from "@/lib/phone";
import { parseRulesForm, rulesToDb } from "@/lib/attendance-rules";
import { createClient } from "@/lib/supabase/server";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .optional()
    .transform((v) => v || null);

const wholeNumber = (max: number) =>
  z.coerce
    .number({ error: "Enter a number." })
    .int("Use a whole number.")
    .min(0, "Cannot be negative.")
    .max(max, `Cannot exceed ${max}.`);

/**
 * One schema for both categories; the category-specific rules are applied in
 * `superRefine` so the messages land on the field that is wrong.
 */
const doctorSchema = z
  .object({
    category: z.enum(["permanent", "on_call"], { error: "Choose a category." }),
    fullName: z
      .string()
      .trim()
      .min(2, "Enter the doctor's full name.")
      .max(120, "Keep the name under 120 characters."),
    // Stored as +91 and ten digits starting 6–9.
    mobile: requiredMobile,
    email: z
      .union([z.literal(""), z.email("Enter a valid email address.")])
      .optional()
      .transform((v) => v || null),
    councilName: optionalText(120, "Keep the council name under 120 characters."),
    registrationNumber: optionalText(40, "Keep the registration number under 40 characters."),
    homeBranchId: optionalText(40, "Choose a branch."),
    reportingManagerUserId: optionalText(40, "Choose a manager."),
    checkinMode: z.enum(["self", "counter"]).default("counter"),
    lateWaiverQuota: wholeNumber(100),
    casualLeaveQuota: wholeNumber(365),
    casualLeavePeriod: z.enum(["monthly", "quarterly", "half_yearly", "yearly"]).default("monthly"),
    leaveAutoApprove: z.boolean(),
    availability: z
      .union([z.literal(""), z.enum(["morning", "evening", "both"])])
      .optional()
      .transform((v) => v || null),
    availableTill: z
      .union([z.literal(""), z.iso.date("Enter a valid date.")])
      .optional()
      .transform((v) => v || null),
    wageCalcEnabled: z.boolean(),
    tdsRateOverride: z
      .union([z.literal(""), z.coerce.number().min(0, "Cannot be negative.").max(100, "Cannot exceed 100%.")])
      .optional()
      .transform((v) => (v === "" || v === undefined ? null : Number(v))),
    tdsExcluded: z.boolean(),
    isActive: z.boolean(),
    branchIds: z.array(z.uuid()),
  })
  .superRefine((v, ctx) => {
    if (v.category === "permanent" && !v.homeBranchId) {
      ctx.addIssue({ code: "custom", path: ["homeBranchId"], message: "A permanent doctor needs a home branch." });
    }
    if (v.branchIds.length === 0 && !v.homeBranchId) {
      ctx.addIssue({ code: "custom", path: ["branchIds"], message: "Assign at least one branch." });
    }
  });

const RATE_KEY = "rate_";

function readForm(formData: FormData) {
  const text = (name: string) => String(formData.get(name) ?? "");
  return {
    category: text("category"),
    fullName: text("fullName"),
    mobile: text("mobile"),
    email: text("email"),
    councilName: text("councilName"),
    registrationNumber: text("registrationNumber"),
    homeBranchId: text("homeBranchId"),
    reportingManagerUserId: text("reportingManagerUserId"),
    checkinMode: text("checkinMode") || undefined,
    lateWaiverQuota: text("lateWaiverQuota") || "0",
    casualLeaveQuota: text("casualLeaveQuota") || "0",
    casualLeavePeriod: text("casualLeavePeriod") || undefined,
    leaveAutoApprove: formData.get("leaveAutoApprove") === "on",
    availability: text("availability"),
    availableTill: text("availableTill"),
    wageCalcEnabled: formData.get("wageCalcEnabled") === "on",
    tdsRateOverride: text("tdsRateOverride"),
    tdsExcluded: formData.get("tdsExcluded") === "on",
    isActive: formData.get("isActive") === "on",
    branchIds: formData.getAll("branchIds").map(String),
  };
}

/** The `check_violation` messages from the `validate_doctor` trigger, in plain words. */
function explain(message: string): string {
  if (message.includes("requires a Home Branch")) return "A permanent doctor needs a home branch.";
  if (message.includes("Counter Check-in")) return "On-call doctors are always checked in at the counter.";
  if (message.includes("ShiftDesk login")) return "On-call doctors cannot have a ShiftDesk login.";
  return message;
}

export async function saveDoctorAction(
  doctorId: string | null,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const canManageAll = can(user, "doctors.manage");
  const canManageOnCall = can(user, "doctors.manage_oncall");
  if (!canManageAll && !canManageOnCall) {
    return { ok: false, error: "You do not have permission to edit doctors." };
  }

  const fail = (error: string, fields?: Record<string, string>): FormState => ({
    ok: false,
    error,
    fields,
    values: formValues(formData),
  });

  const parsed = doctorSchema.safeParse(readForm(formData));
  if (!parsed.success) return fail("Check the highlighted fields.", fieldErrors(parsed.error));
  const v = parsed.data;
  const permanent = v.category === "permanent";

  // A scoped-only login may only touch on-call doctors — not permanent
  // ones, and not an on-call doctor it is trying to turn permanent. RLS
  // enforces the same at the database level; this gives a clear message
  // before that happens.
  if (!canManageAll) {
    if (permanent) {
      return fail("Your role can only add or edit on-call doctors.");
    }
    if (doctorId) {
      const supabase = await createClient();
      const { data: existing } = await supabase.from("doctors").select("category_code").eq("id", doctorId).maybeSingle();
      if (!existing || existing.category_code !== "on_call") {
        return fail("Your role can only edit on-call doctors.");
      }
    }
  }
  // Own rounding rules: permanent doctors only, and only while switched on.
  const ownRules = permanent && formData.get("ownRounding") === "on" ? parseRulesForm(formData) : null;
  if (ownRules && !ownRules.ok) return fail("Check the highlighted fields.", ownRules.fields);

  // The home branch is always one of the doctor's branches.
  const branchIds = [...new Set([...v.branchIds, ...(v.homeBranchId ? [v.homeBranchId] : [])])];

  // Hourly rates, only for users allowed to set them (RLS enforces the same).
  const canEditRates = can(user, "settings.wage.manage");
  const rates = new Map<string, number | null>();
  if (canEditRates) {
    for (const id of branchIds) {
      const raw = String(formData.get(RATE_KEY + id) ?? "").trim();
      if (raw === "") {
        rates.set(id, null);
        continue;
      }
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > 100000) {
        return fail("Check the highlighted fields.", { [RATE_KEY + id]: "Enter an hourly rate between 0 and 1,00,000." });
      }
      rates.set(id, Math.round(n * 100) / 100);
    }
  }

  const supabase = await createClient();

  // References are checked through RLS, so another tenant's ids read as missing.
  const [{ data: okBranches }, manager] = await Promise.all([
    supabase.from("branches").select("id").in("id", branchIds),
    v.reportingManagerUserId
      ? supabase.from("users").select("id").eq("id", v.reportingManagerUserId).maybeSingle()
      : Promise.resolve({ data: { id: null } }),
  ]);
  if ((okBranches ?? []).length !== branchIds.length) {
    return fail("One of the chosen branches no longer exists.", { branchIds: "Choose the branches again." });
  }
  if (!manager.data) {
    return fail("That reporting manager no longer exists.", { reportingManagerUserId: "Choose again." });
  }

  const row = {
    category_code: v.category,
    full_name: v.fullName,
    mobile: v.mobile,
    email: v.email,
    council_name: v.councilName,
    registration_number: v.registrationNumber,
    home_branch_id: permanent ? v.homeBranchId : (v.homeBranchId ?? null),
    reporting_manager_user_id: v.reportingManagerUserId,
    // On-call doctors have no login, so the counter checks them in.
    checkin_mode: permanent ? v.checkinMode : ("counter" as const),
    late_waiver_quota: v.lateWaiverQuota,
    rounding_rules: ownRules?.ok ? rulesToDb(ownRules.value) : null,
    casual_leave_quota: v.casualLeaveQuota,
    casual_leave_period: v.casualLeavePeriod,
    leave_auto_approve: v.leaveAutoApprove,
    availability: permanent ? null : v.availability,
    available_till: permanent ? null : v.availableTill,
    wage_calc_enabled: v.wageCalcEnabled,
    tds_rate_override: v.tdsRateOverride,
    tds_excluded: v.tdsExcluded,
    is_active: v.isActive,
  };

  // The id is minted here rather than read back: until its branches are
  // linked, a non-admin's RLS cannot see the new row to return it.
  const id = doctorId ?? crypto.randomUUID();
  const { error } = doctorId
    ? await supabase.from("doctors").update(row).eq("id", doctorId)
    : await supabase.from("doctors").insert({ ...row, id, entity_id: user.entity.id });
  if (error) {
    if (error.code === "23514") return fail(explain(error.message));
    return fail(`Could not save the doctor: ${error.message}`);
  }

  // Branch links: add the new ones, drop the removed ones.
  const { data: existing } = await supabase.from("doctor_branches").select("branch_id").eq("doctor_id", id);
  const before = new Set((existing ?? []).map((l) => l.branch_id));
  const added = branchIds.filter((b) => !before.has(b));
  const removed = [...before].filter((b) => !branchIds.includes(b));
  if (added.length) {
    const { error: e } = await supabase
      .from("doctor_branches")
      .insert(added.map((branch_id) => ({ entity_id: user.entity.id, doctor_id: id, branch_id })));
    if (e) return fail(`Saved the doctor, but could not assign branches: ${e.message}`);
  }
  if (removed.length) {
    const { error: e } = await supabase.from("doctor_branches").delete().eq("doctor_id", id).in("branch_id", removed);
    if (e) return fail(`Saved the doctor, but could not remove a branch: ${e.message}`);
  }

  if (canEditRates) {
    const today = todayIn(user.entity.timezone);
    const rateError = await syncRates(supabase, user.entity.id, id, today, rates, removed);
    if (rateError) return fail(`Saved the doctor, but could not save the rates: ${rateError}`);
  }

  revalidatePath("/app/doctors", "layout");
  revalidatePath("/app/users");
  redirect(`/app/users?type=doctor&saved=${encodeURIComponent(v.fullName)}`);
}

/**
 * Rates are history, not a single value: wages for last month must still use
 * last month's rate. A change therefore closes the current row yesterday and
 * opens a new one today. A row that only started today is edited in place,
 * so correcting a typo does not leave a zero-day period behind.
 */
async function syncRates(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entityId: string,
  doctorId: string,
  today: string,
  wanted: Map<string, number | null>,
  removedBranches: string[],
): Promise<string | null> {
  const { data: current, error } = await supabase
    .from("doctor_branch_rates")
    .select("id, branch_id, hourly_rate, effective_from")
    .eq("doctor_id", doctorId)
    .lte("effective_from", today)
    .or(`effective_to.is.null,effective_to.gte.${today}`);
  if (error) return error.message;

  const byBranch = new Map((current ?? []).map((r) => [r.branch_id, r]));
  const yesterday = addDays(today, -1);

  const end = async (r: { id: string; effective_from: string }) =>
    r.effective_from >= today
      ? supabase.from("doctor_branch_rates").delete().eq("id", r.id)
      : supabase.from("doctor_branch_rates").update({ effective_to: yesterday }).eq("id", r.id);

  for (const branchId of [...wanted.keys(), ...removedBranches]) {
    const rate = wanted.get(branchId) ?? null;
    const now = byBranch.get(branchId);
    if (now && rate !== null && Number(now.hourly_rate) === rate) continue;

    if (now) {
      if (rate !== null && now.effective_from >= today) {
        const { error: e } = await supabase.from("doctor_branch_rates").update({ hourly_rate: rate }).eq("id", now.id);
        if (e) return e.message;
        continue;
      }
      const { error: e } = await end(now);
      if (e) return e.message;
    }
    if (rate !== null) {
      const { error: e } = await supabase.from("doctor_branch_rates").insert({
        entity_id: entityId,
        doctor_id: doctorId,
        branch_id: branchId,
        hourly_rate: rate,
        effective_from: today,
      });
      if (e) return e.message;
    }
  }
  return null;
}
