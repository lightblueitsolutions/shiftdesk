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
  defaultTdsRate: number;
  swapEnabled: boolean;
  swapNeedsCounterparty: boolean;
  swapNeedsApprover: boolean;
  offerEnabled: boolean;
  offerInitiator: "doctor_only" | "staff_only" | "both";
};

export async function getOrgSettings(entityId: string): Promise<OrgSettings | null> {
  const supabase = await createClient();
  const { data: e } = await supabase
    .from("entities")
    .select(
      "legal_name, trade_name, entity_type, cin_llpin, incorporation_date, pan, super_admin_email, super_admin_phone, support_email, support_phone, website, timezone, org_id, subscription_tier, subscription_status, default_tds_rate, shift_swap_enabled, shift_swap_requires_counterparty_approval, shift_swap_requires_approver_approval, shift_offer_enabled, shift_offer_initiator_mode",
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
    defaultTdsRate: Number(e.default_tds_rate),
    swapEnabled: e.shift_swap_enabled,
    swapNeedsCounterparty: e.shift_swap_requires_counterparty_approval,
    swapNeedsApprover: e.shift_swap_requires_approver_approval,
    offerEnabled: e.shift_offer_enabled,
    offerInitiator: e.shift_offer_initiator_mode as OrgSettings["offerInitiator"],
  };
}
