import "server-only";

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
  orgId: number;
  tier: string;
  subscriptionStatus: string;
  subscriptionStartedOn: string | null;
  graceUntil: string | null;
  defaultTdsRate: number;
  swapEnabled: boolean;
  swapNeedsCounterparty: boolean;
  swapNeedsApprover: boolean;
  offerEnabled: boolean;
  offerInitiator: "doctor_only" | "staff_only" | "both";
  checkinOverdueHours: number;
  pushMasterEnabled: boolean;
  emailMasterEnabled: boolean;
  defaultPayTypeNote: string;
};

export async function getOrgSettings(entityId: string): Promise<OrgSettings | null> {
  const supabase = await createClient();
  const { data: e } = await supabase
    .from("entities")
    .select(
      "legal_name, trade_name, entity_type, cin_llpin, incorporation_date, pan, super_admin_email, super_admin_phone, support_email, support_phone, website, timezone, org_id, subscription_tier, subscription_status, subscription_started_on, grace_until, default_tds_rate, shift_swap_enabled, shift_swap_requires_counterparty_approval, shift_swap_requires_approver_approval, shift_offer_enabled, shift_offer_initiator_mode, checkin_overdue_hours, push_notifications_master_enabled, email_notifications_master_enabled, default_pay_type_note",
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
    orgId: e.org_id,
    tier: e.subscription_tier,
    subscriptionStatus: e.subscription_status,
    subscriptionStartedOn: e.subscription_started_on,
    graceUntil: e.grace_until,
    defaultTdsRate: Number(e.default_tds_rate),
    swapEnabled: e.shift_swap_enabled,
    swapNeedsCounterparty: e.shift_swap_requires_counterparty_approval,
    swapNeedsApprover: e.shift_swap_requires_approver_approval,
    offerEnabled: e.shift_offer_enabled,
    offerInitiator: e.shift_offer_initiator_mode as OrgSettings["offerInitiator"],
    checkinOverdueHours: e.checkin_overdue_hours,
    pushMasterEnabled: e.push_notifications_master_enabled,
    emailMasterEnabled: e.email_notifications_master_enabled,
    defaultPayTypeNote: e.default_pay_type_note,
  };
}

/** Just the org-wide push/email switches, for the gate in `lib/push/send.ts` and `lib/email/notify.ts`. */
export async function getNotificationMasterToggles(entityId: string): Promise<{ push: boolean; email: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("entities")
    .select("push_notifications_master_enabled, email_notifications_master_enabled")
    .eq("id", entityId)
    .maybeSingle();
  return { push: data?.push_notifications_master_enabled ?? true, email: data?.email_notifications_master_enabled ?? true };
}

/** Just the "forgot to check out" threshold, for the self check-in/out button — cheaper than the full OrgSettings read. */
export async function getCheckinOverdueHours(entityId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase.from("entities").select("checkin_overdue_hours").eq("id", entityId).maybeSingle();
  return data?.checkin_overdue_hours ?? 18;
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
