"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser } from "@/lib/auth/session";
import { fieldErrors, type FormState } from "@/lib/forms";
import { autoCheckoutToDb, parseAutoCheckoutForm, parseRulesForm, rulesToDb } from "@/lib/attendance-rules";
import { createClient } from "@/lib/supabase/server";
import { timeZones } from "@/lib/settings/zones";
import { isSupportedCurrency } from "@/lib/currency";
import { optionalPhone } from "@/lib/phone";
import type { Database } from "@/types/database";

type EntityUpdate = Database["public"]["Tables"]["entities"]["Update"];

async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "settings.organisation.manage")) redirect("/app");
  return user;
}

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters.`)
    .transform((v) => (v === "" ? null : v));

const ZONES = new Set(timeZones());

const orgSchema = z.object({
  legalName: z.string().trim().min(2, "Enter the legal name.").max(200),
  tradeName: text(200),
  entityType: text(80),
  cinLlpin: text(30),
  incorporationDate: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a date.")
    .transform((v) => (v === "" ? null : v)),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), "A PAN looks like ABCDE1234F.")
    .transform((v) => (v === "" ? null : v)),
  superAdminEmail: z.string().trim().email("Enter an email address."),
  superAdminPhone: optionalPhone,
  supportEmail: z
    .string()
    .trim()
    .refine((v) => v === "" || z.string().email().safeParse(v).success, "Enter an email address.")
    .transform((v) => (v === "" ? null : v)),
  supportPhone: optionalPhone,
  website: text(200),
  timezone: z.string().refine((v) => ZONES.has(v), "Choose a time zone."),
  currencyCode: z.string().refine(isSupportedCurrency, "Choose a currency."),
  checkinOverdueHours: z.coerce
    .number()
    .int("Enter a whole number of hours.")
    .min(1, "Must be at least 1 hour.")
    .max(72, "Must be 72 hours or less."),
  checkinWindowMinutes: z.coerce
    .number()
    .int("Enter a whole number of minutes.")
    .min(5, "Must be at least 5 minutes.")
    .max(1440, "Must be 1440 minutes (24 hours) or less."),
  backdateMaxDays: z.coerce
    .number()
    .int("Enter a whole number of days.")
    .min(0, "Must be 0 or more.")
    .max(90, "Must be 90 days or less."),
});

function strings(formData: FormData) {
  return Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
}

async function save(update: EntityUpdate, tab: string, entityId: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.from("entities").update(update).eq("id", entityId);
  if (error) return { ok: false, error: `Could not save: ${error.message}` };
  revalidatePath("/app", "layout");
  redirect(`/app/settings?tab=${tab}&notice=${encodeURIComponent("Settings saved.")}`);
}

export async function saveOrganisationAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireAdmin();
  const values = strings(formData);
  const parsed = orgSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values };
  const v = parsed.data;
  return save(
    {
      allow_delete_published_shifts: formData.get("allowDeletePublishedShifts") === "on",
      whatsapp_link_requires_published: formData.get("whatsappLinkRequiresPublished") === "on",
      legal_name: v.legalName,
      trade_name: v.tradeName,
      entity_type: v.entityType,
      cin_llpin: v.cinLlpin,
      incorporation_date: v.incorporationDate,
      pan: v.pan,
      super_admin_email: v.superAdminEmail,
      super_admin_phone: v.superAdminPhone,
      support_email: v.supportEmail,
      support_phone: v.supportPhone,
      website: v.website,
      timezone: v.timezone,
      currency_code: v.currencyCode,
      checkin_overdue_hours: v.checkinOverdueHours,
      checkin_window_minutes: v.checkinWindowMinutes,
      backdate_max_days: v.backdateMaxDays,
    },
    "organisation",
    user.entity.id,
  );
}

export async function saveWageAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireAdmin();
  const values = strings(formData);
  const rate = Number(values.defaultTdsRate);
  if (values.defaultTdsRate === "" || !Number.isFinite(rate) || rate < 0 || rate > 100) {
    return { ok: false, error: "Check the highlighted fields.", fields: { defaultTdsRate: "Enter a rate from 0 to 100." }, values };
  }
  return save(
    {
      default_tds_rate: Math.round(rate * 100) / 100,
      apply_tds_to_oncall: formData.get("applyTdsToOncall") === "on",
    },
    "wage",
    user.entity.id,
  );
}

export async function saveNotificationTogglesAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireAdmin();
  const payTypeNote = String(formData.get("defaultPayTypeNote") ?? "").trim();
  if (payTypeNote.length < 2 || payTypeNote.length > 200) {
    return { ok: false, error: "Check the highlighted fields.", fields: { defaultPayTypeNote: "Enter a short pay-type note." } };
  }
  return save(
    {
      push_notifications_master_enabled: formData.get("pushMasterEnabled") === "on",
      email_notifications_master_enabled: formData.get("emailMasterEnabled") === "on",
      default_pay_type_note: payTypeNote,
    },
    "notifications",
    user.entity.id,
  );
}

export async function saveRequestsAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireAdmin();
  const mode = String(formData.get("offerInitiator") ?? "both");
  if (!["doctor_only", "staff_only", "both"].includes(mode)) return { ok: false, error: "Choose who may offer shifts." };
  const on = (n: string) => formData.get(n) === "on";
  return save(
    {
      shift_swap_enabled: on("swapEnabled"),
      shift_swap_requires_counterparty_approval: on("swapNeedsCounterparty"),
      shift_swap_requires_approver_approval: on("swapNeedsApprover"),
      shift_offer_enabled: on("offerEnabled"),
      shift_offer_initiator_mode: mode as "doctor_only" | "staff_only" | "both",
    },
    "requests",
    user.entity.id,
  );
}

/** Settings > MCP: whether this organisation's users may connect AI apps at all. */
export async function saveMcpAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireAdmin();
  return save({ mcp_enabled: formData.get("mcpEnabled") === "on" }, "mcp", user.entity.id);
}

/** Settings > Attendance Rules: the organisation's rounding and auto checkout defaults. */
export async function saveAttendanceRulesAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireAdmin();
  const values = strings(formData);
  const rules = parseRulesForm(formData);
  const auto = parseAutoCheckoutForm(formData);
  if (!rules.ok || !auto.ok) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fields: { ...(rules.ok ? {} : rules.fields), ...(auto.ok ? {} : auto.fields) },
      values,
    };
  }
  return save(
    { rounding_rules: rulesToDb(rules.value), auto_checkout: autoCheckoutToDb(auto.value) },
    "attendance",
    user.entity.id,
  );
}
