import { cn } from "@/lib/utils";

/**
 * The ShiftDesk mark: a rounded square holding a blocky "S", built from five
 * straight bars (the same shape a seven-segment "5" draws) rather than a
 * typeset letterform so it stays crisp down to a 16px favicon.
 *
 * Drawn rather than imported so it inherits currentColor and stays crisp at
 * the sizes the nav and the sign-in card use.
 */
export function ShiftDeskMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-8", className)}
    >
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <g className="fill-white">
        <rect x="9" y="7" width="14" height="4" rx="2" />
        <rect x="9" y="7" width="4" height="9" rx="2" />
        <rect x="9" y="14" width="14" height="4" rx="2" />
        <rect x="19" y="15" width="4" height="9" rx="2" />
        <rect x="9" y="21" width="14" height="4" rx="2" />
      </g>
    </svg>
  );
}

export function ShiftDeskWordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-heading text-lg font-semibold tracking-tight",
        className,
      )}
    >
      <ShiftDeskMark className="size-7" />
      ShiftDesk
    </span>
  );
}
