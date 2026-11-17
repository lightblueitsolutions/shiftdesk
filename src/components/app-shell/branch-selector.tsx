"use client";

import { Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { setSelectedBranchAction } from "@/lib/branches/selection-actions";
import { cn } from "@/lib/utils";

export type BranchOption = {
  id: string;
  shortName: string;
  branchCode: string | null;
};

export type BranchSelectorProps = {
  branches: BranchOption[];
  /** null means "All Branches". */
  selectedBranchId: string | null;
};

/**
 * Top-left branch picker. Narrows every module's queries to one branch, or
 * clears back to "All Branches". Only rendered when the caller can see more
 * than one branch — see AppShell, which falls back to a plain label.
 */
export function BranchSelector({ branches, selectedBranchId }: BranchSelectorProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const current = branches.find((b) => b.id === selectedBranchId);
  const label = current ? current.shortName : "All Branches";

  function choose(branchId: string | null) {
    startTransition(async () => {
      await setSelectedBranchAction(branchId);
      router.refresh();
    });
  }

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
          "invisible absolute top-full left-0 z-60 min-w-[220px] -translate-y-1.5 rounded-[10px] border bg-popover p-1.5 opacity-0 shadow-[0_14px_32px_rgba(20,30,50,0.10)] transition-[opacity,transform,visibility] duration-150",
          "group-hover:visible group-hover:translate-y-0 group-hover:opacity-100",
          "group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100",
        )}
      >
        <button
          type="button"
          onClick={() => choose(null)}
          className="flex w-full items-center justify-between gap-2 whitespace-nowrap rounded-[7px] px-3 py-[9px] text-left text-[13.5px] text-foreground outline-none transition-colors hover:bg-muted hover:text-primary focus-visible:bg-muted"
        >
          All Branches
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
