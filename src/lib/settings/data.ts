import "server-only";

import {
  autoCheckoutFromDb,
  DEFAULT_AUTO_CHECKOUT,
  DEFAULT_ROUNDING,
  rulesFromDb,
  type AutoCheckout,
  type RoundingRules,
} from "@/lib/attendance-rules";
import { createClient } from "@/lib/supabase/server";

export type OrgSettings = {
  legalName: string;
  tradeName: string | null;
  entityType: string | null;
  cinLlpin: string | null;
  incorporationDate: string | null;
  pan: string | null;
  superAdminEmail: string;
  superAdminPhone: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  website: string | null;
  timezone: string;
  currencyCode: string;
  orgId: number;
  tier: string;
  subscriptionStatus: string;
  subscriptionStartedOn: string | null;
  graceUntil: string | null;
  defaultTdsRate: number;
  applyTdsToOncall: boolean;
  swapEnabled: boolean;
  mcpEnabled: boolean;
  swapNeedsCounterparty: boolean;
  swapNeedsApprover: boolean;
  offerEnabled: boolean;
  offerInitiator: "doctor_only" | "staff_only" | "both";
  checkinOverdueHours: number;
  backdateMaxDays: number;
  checkinWindowMinutes: number;
  allowDeletePublishedShifts: boolean;
  whatsappLinkRequiresPublished: boolean;
  pushMasterEnabled: boolean;
  emailMasterEnabled: boolean;
  defaultPayTypeNote: string;
  roundingRules: RoundingRules;
  autoCheckout: AutoCheckout;
};

export async function getOrgSettings(entityId: string): Promise<OrgSettings | null> {
  const supabase = await createClient();
  const { data: e } = await supabase
    .from("entities")
    .select(
      "legal_name, trade_name, entity_type, cin_llpin, incorporation_date, pan, super_admin_email, super_admin_phone, support_email, support_phone, website, timezone, currency_code, org_id, subscription_tier, subscription_status, subscription_started_on, grace_until, default_tds_rate, apply_tds_to_oncall, shift_swap_enabled, shift_swap_requires_counterparty_approval, shift_swap_requires_approver_approval, shift_offer_enabled, shift_offer_initiator_mode, checkin_overdue_hours, backdate_max_days, checkin_window_minutes, allow_delete_published_shifts, whatsapp_link_requires_published, push_notifications_master_enabled, email_notifications_master_enabled, default_pay_type_note, rounding_rules, auto_checkout, mcp_enabled",
    )
    .eq("id", entityId)
    .maybeSingle();
  if (!e) return null;
  return {
    legalName: e.legal_name,
    tradeName: e.trade_name,
    entityType: e.entity_type,
    cinLlpin: e.cin_llpin,
    incorporationDate: e.incorporation_date,
    pan: e.pan,
    superAdminEmail: e.super_admin_email,
    superAdminPhone: e.super_admin_phone,
    supportEmail: e.support_email,
    supportPhone: e.support_phone,
    website: e.website,
    timezone: e.timezone,
    currencyCode: e.currency_code,
    orgId: e.org_id,
    tier: e.subscription_tier,
    subscriptionStatus: e.subscription_status,
    subscriptionStartedOn: e.subscription_started_on,
    graceUntil: e.grace_until,
    defaultTdsRate: Number(e.default_tds_rate),
    applyTdsToOncall: e.apply_tds_to_oncall,
    swapEnabled: e.shift_swap_enabled,
    mcpEnabled: e.mcp_enabled,
    swapNeedsCounterparty: e.shift_swap_requires_counterparty_approval,
    swapNeedsApprover: e.shift_swap_requires_approver_approval,
    offerEnabled: e.shift_offer_enabled,
    offerInitiator: e.shift_offer_initiator_mode as OrgSettings["offerInitiator"],
    checkinOverdueHours: e.checkin_overdue_hours,
    backdateMaxDays: e.backdate_max_days,
    checkinWindowMinutes: e.checkin_window_minutes,
    allowDeletePublishedShifts: e.allow_delete_published_shifts,
    whatsappLinkRequiresPublished: e.whatsapp_link_requires_published,
    pushMasterEnabled: e.push_notifications_master_enabled,
    emailMasterEnabled: e.email_notifications_master_enabled,
    defaultPayTypeNote: e.default_pay_type_note,
    roundingRules: rulesFromDb(e.rounding_rules) ?? DEFAULT_ROUNDING,
    autoCheckout: autoCheckoutFromDb(e.auto_checkout) ?? DEFAULT_AUTO_CHECKOUT,
  };
}

/** Just the "forgot to check out" threshold, for the self check-in/out button — cheaper than the full OrgSettings read. */
export async function getCheckinOverdueHours(entityId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("entities").select("checkin_overdue_hours").eq("id", entityId).maybeSingle();
  return data?.checkin_overdue_hours ?? 18;
}

/** Just the on-call TDS toggle, for the doctor form — cheaper than the full OrgSettings read. */
export async function getApplyTdsToOncall(entityId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("entities").select("apply_tds_to_oncall").eq("id", entityId).maybeSingle();
  return data?.apply_tds_to_oncall ?? true;
}

/** Just the WhatsApp-link publish gate, for the shift editor's WhatsApp/Copy buttons — cheaper than the full OrgSettings read. */
export async function getWhatsappLinkRequiresPublished(entityId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("entities").select("whatsapp_link_requires_published").eq("id", entityId).maybeSingle();
  return data?.whatsapp_link_requires_published ?? false;
}

/**
 * The two counter-entry limits (10 Dec 2026): how long after the scheduled
 * start the live "Check in now" button stays offered, and how many days in
 * the past a typed entry may date a shift. Cheaper than the full OrgSettings
 * read for the server actions that only need these.
 */
export async function getAttendanceEntryLimits(entityId: string): Promise<{ checkinWindowMinutes: number; backdateMaxDays: number }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("entities")
    .select("checkin_window_minutes, backdate_max_days")
    .eq("id", entityId)
    .maybeSingle();
  return {
    checkinWindowMinutes: data?.checkin_window_minutes ?? 120,
    backdateMaxDays: data?.backdate_max_days ?? 2,
  };
}

/** Branches the entity has in use, active and inactive, for the plan's branch cap. */
export async function countBranches(entityId: string): Promise<{ total: number; active: number }> {
  const supabase = await createClient();
  const [all, active] = await Promise.all([
    supabase.from("branches").select("id", { count: "exact", head: true }).eq("entity_id", entityId),
    supabase.from("branches").select("id", { count: "exact", head: true }).eq("entity_id", entityId).eq("is_active", true),
  ]);
  return { total: all.count ?? 0, active: active.count ?? 0 };
}

export type RuleOverrides = {
  branches: { id: string; name: string; rounding: boolean; autoCheckout: boolean }[];
  doctors: { id: string; name: string }[];
};

/** Which branches and permanent doctors set their own attendance rules. */
export async function listRuleOverrides(): Promise<RuleOverrides> {
  const supabase = await createClient();
  const [b, d] = await Promise.all([
    supabase
      .from("branches")
      .select("id, short_name, rounding_rules, auto_checkout")
      .or("rounding_rules.not.is.null,auto_checkout.not.is.null")
      .order("short_name")
      .limit(50),
    supabase
      .from("doctors")
      .select("id, full_name")
      .not("rounding_rules", "is", null)
      .eq("category_code", "permanent")
      .order("full_name")
      .limit(50),
  ]);
  return {
    branches: (b.data ?? []).map((r) => ({
      id: r.id,
      name: r.short_name,
      rounding: r.rounding_rules !== null,
      autoCheckout: r.auto_checkout !== null,
    })),
    doctors: (d.data ?? []).map((r) => ({ id: r.id, name: r.full_name })),
  };
}

/** The organisation's rounding and auto checkout defaults, for override forms. */
export async function getAttendanceDefaults(entityId: string): Promise<{ rounding: RoundingRules; autoCheckout: AutoCheckout }> {
  const supabase = await createClient();
  const { data } = await supabase.from("entities").select("rounding_rules, auto_checkout").eq("id", entityId).maybeSingle();
  return {
    rounding: rulesFromDb(data?.rounding_rules) ?? DEFAULT_ROUNDING,
    autoCheckout: autoCheckoutFromDb(data?.auto_checkout) ?? DEFAULT_AUTO_CHECKOUT,
  };
}
