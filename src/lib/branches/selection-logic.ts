/**
 * Pure logic shared by the branch cookie resolver (selection.ts, which needs
 * "server-only" and next/headers) and the top-bar selector (a client
 * component) — kept here, free of both, so it can be unit tested directly.
 */

/**
 * Resolves a raw branch-cookie value against the caller's own permitted
 * branches. A cookie that names a branch outside that list — forged,
 * stale, or left over from a different login on a shared device — is
 * never trusted: it resolves to null ("every permitted branch"), the same
 * as no cookie at all. With one or zero permitted branches there is
 * nothing to narrow to, so the result is always null.
 */
export function resolveSelectedBranchId(
  raw: string | undefined,
  visibleBranchIds: readonly string[],
): string | null {
  if (visibleBranchIds.length <= 1) return null;
  return raw && visibleBranchIds.includes(raw) ? raw : null;
}

export type BranchSelectorBranch = { id: string; shortName: string };

export type BranchSelectorView =
  | { mode: "label"; label: string }
  | { mode: "dropdown"; label: string; aggregateLabel: string };

/**
 * What the top-bar selector should show. `branches` must already be the
 * caller's permitted set (RLS-scoped), never the whole entity for a
 * restricted login — this function only decides label and dropdown-vs-plain,
 * it does not do any permission filtering itself.
 *
 * `canViewAllBranches` is true only for an entity admin or someone holding
 * `branches.manage`, for whom `branches` already is the whole entity: the
 * aggregate option can truthfully read "All Branches". Anyone else only
 * ever gets their assigned subset, so the aggregate option reads "All my
 * branches" — "All Branches" would overstate their reach.
 */
export function resolveBranchSelectorView(
  branches: readonly BranchSelectorBranch[],
  selectedBranchId: string | null,
  canViewAllBranches: boolean,
): BranchSelectorView {
  const aggregateLabel = canViewAllBranches ? "All Branches" : "All my branches";

  if (branches.length <= 1) {
    return { mode: "label", label: branches[0]?.shortName ?? "No branch" };
  }

  const current = branches.find((b) => b.id === selectedBranchId);
  return { mode: "dropdown", label: current ? current.shortName : aggregateLabel, aggregateLabel };
}
