import "server-only";

import { createClient } from "@/lib/supabase/server";

export type IncentiveType = { id: string; name: string; isActive: boolean; inUse: boolean };

/**
 * The entity's incentive types, active first then by name. RLS scopes the
 * rows to the caller's entity. `inUse` says whether any payroll line points
 * at the type, which decides between Delete and Archive in Settings.
 */
export async function listIncentiveTypes(opts: { activeOnly?: boolean; withUsage?: boolean } = {}): Promise<IncentiveType[]> {
  const supabase = await createClient();
  let query = supabase
    .from("incentive_types")
    .select(opts.withUsage ? "id, name, is_active, fee_line_items(count)" : "id, name, is_active")
    .order("is_active", { ascending: false })
    .order("name")
    .limit(200);
  if (opts.activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load incentive types: ${error.message}`);
  type Row = { id: string; name: string; is_active: boolean; fee_line_items?: { count: number }[] };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id,
    name: r.name,
    isActive: r.is_active,
    inUse: (r.fee_line_items?.[0]?.count ?? 0) > 0,
  }));
}
