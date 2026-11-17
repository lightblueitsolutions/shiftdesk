import "server-only";

import { cookies } from "next/headers";

import { createClient } from "@/lib/supabase/server";

export const BRANCH_COOKIE = "sd_branch";

/**
 * The branch the top-bar selector has narrowed the whole app to, or null for
 * "All Branches". Validated against the caller's own visible branches on
 * every read, so a stale cookie (a branch since deactivated, or one from a
 * different login on a shared device) can never leak another branch's rows —
 * RLS would already stop that, but this keeps a deactivated branch's id from
 * quietly surviving as a filter no page can satisfy.
 */
export async function getSelectedBranchId(
  visibleBranchIds: readonly string[],
): Promise<string | null> {
  if (visibleBranchIds.length <= 1) return null;
  const store = await cookies();
  const raw = store.get(BRANCH_COOKIE)?.value;
  return raw && visibleBranchIds.includes(raw) ? raw : null;
}

/**
 * Convenience for module pages that only need the filter, not the branch
 * list itself: looks up the caller's visible active branches (RLS-scoped)
 * and resolves the selection against them in one call.
 */
export async function getActiveSelectedBranchId(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("branches").select("id").eq("is_active", true);
  return getSelectedBranchId((data ?? []).map((b) => b.id));
}
