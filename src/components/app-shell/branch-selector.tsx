"use client";

import { Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { setSelectedBranchAction } from "@/lib/branches/selection-actions";
import { resolveBranchSelectorView } from "@/lib/branches/selection-logic";
import { cn } from "@/lib/utils";

export type BranchOption = {
  id: string;
  shortName: string;
  branchCode: string | null;
};

export type BranchSelectorProps = {
  branches: BranchOption[];
  /** null means "every branch this selector offers" — see canViewAllBranches. */
  selectedBranchId: string | null;
  /**
   * True only for an entity admin or someone holding `branches.manage`: for
   * them "branches" is already every branch in the entity, so the aggregate
   * option is truthfully "All Branches". Anyone else only ever sees the
   * branches they are assigned to, so the aggregate option reads "All my
   * branches" instead — "All Branches" would claim entity-wide reach they
   * don't have.
   */
  canViewAllBranches: boolean;
};

/**
 * Top-left branch picker. Narrows every module's queries to one branch, or
 * clears back to the aggregate option. `branches` is already the caller's
 * permitted set (RLS-scoped in the layout), never the whole entity for a
 * restricted login, so a single permitted branch renders as a plain label —
 * there is nothing to switch to — and more than one renders the dropdown,
 * listing only those branches.
 */
export function BranchSelector({ branches, selectedBranchId, canViewAllBranches }: BranchSelectorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function choose(branchId: string | null) {
    startTransition(async () => {
      await setSelectedBranchAction(branchId);
      router.refresh();
    });
  }

  const view = resolveBranchSelectorView(branches, selectedBranchId, canViewAllBranches);

  if (view.mode === "label") {
    return (
      <div className="flex min-w-0 shrink-0 items-center gap-2 rounded-lg border bg-muted/60 px-2.5 py-1.5 text-[13px]">
        <span className="max-w-32 truncate font-semibold text-foreground">{view.label}</span>
      </div>
    );
  }

  const { label, aggregateLabel } = view;

  return (
    <div className="group relative flex h-full items-center">
      <button
        type="button"
        aria-haspopup="true"
        disabled={isPending}
        className={cn(
          "flex min-w-0 shrink-0 items-center gap-2 rounded-lg border bg-muted/60 px-2.5 py-1.5 text-[13px] outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50",
          isPending && "opacity-60",
        )}
      >
        <span className="max-w-32 truncate font-semibold text-foreground">{label}</span>
        <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
      </button>
      <div
        className={cn(
          "invisible absolute top-full left-0 z-60 min-w-[220px] -translate-y-1.5 rounded-[10px] border bg-popover p-1.5 opacity-0 shadow-[var(--shadow-menu)] transition-[opacity,transform,visibility] duration-150",
          "group-hover:visible group-hover:translate-y-0 group-hover:opacity-100",
          "group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100",
        )}
      >
        <button
          type="button"
          onClick={() => choose(null)}
          className="flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-[7px] px-3 py-[9px] text-left text-[13.5px] text-foreground outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:bg-muted"
        >
          {aggregateLabel}
          {selectedBranchId === null ? <Check className="size-3.5 text-primary" /> : null}
        </button>
        <div className="mx-1 my-1 h-px bg-border" />
        {branches.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => choose(b.id)}
            className="flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-[7px] px-3 py-[9px] text-left text-[13.5px] text-foreground outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:bg-muted"
          >
            <span className="truncate">
              {b.shortName}
              {b.branchCode ? <span className="ml-1.5 font-mono text-xs text-muted-foreground">{b.branchCode}</span> : null}
            </span>
            {selectedBranchId === b.id ? <Check className="size-3.5 shrink-0 text-primary" /> : null}
          </button>
        ))}
      </div>
    </div>
  );
}
