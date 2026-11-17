import "server-only";

import { createClient } from "@/lib/supabase/server";

export type EntitySummary = {
  id: string;
  orgId: number;
  legalName: string;
  tradeName: string | null;
  subscriptionTier: string;
  subscriptionStatus: string;
  isActive: boolean;
  branchCount: number;
  createdAt: string;
};

/**
 * Every tenant on the platform. RLS (`entities_select`) already scopes this
 * to platform admins — the session-scoped client is enough, no service role
 * needed, same as every write in lib/platform/actions.ts.
 */
export async function listEntities(): Promise<EntitySummary[]> {
  const supabase = await createClient();
  const { data: entities, error } = await supabase
    .from("entities")
    .select("id, org_id, legal_name, trade_name, subscription_tier, subscription_status, is_active, created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load tenants: ${error.message}`);

  const { data: branches } = await supabase.from("branches").select("entity_id");
  const branchCounts = new Map<string, number>();
  for (const b of branches ?? []) branchCounts.set(b.entity_id, (branchCounts.get(b.entity_id) ?? 0) + 1);

  return (entities ?? []).map((e) => ({
    id: e.id,
    orgId: e.org_id,
    legalName: e.legal_name,
    tradeName: e.trade_name,
    subscriptionTier: e.subscription_tier,
    subscriptionStatus: e.subscription_status,
    isActive: e.is_active,
    branchCount: branchCounts.get(e.id) ?? 0,
    createdAt: e.created_at,
  }));
}
