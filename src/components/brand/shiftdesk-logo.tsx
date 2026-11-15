import { cn } from "@/lib/utils";

/**
 * The ShiftDesk mark: a rounded square holding two staggered bars, read as two
 * shifts sitting on consecutive rows of a roster.
 *
 * The lower bar is offset rather than aligned — flush left on both rows reads
 * as an equals sign instead of a schedule.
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
      <rect x="6" y="10" width="13" height="4" rx="2" className="fill-white" />
      <rect
        x="12"
        y="18"
        width="14"
        height="4"
        rx="2"
        className="fill-white/55"
      />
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
