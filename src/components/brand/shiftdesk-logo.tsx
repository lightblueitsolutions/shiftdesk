import { cn } from "@/lib/utils";

/**
 * The ShiftDesk app icon: the design system's own asset
 * (`public/logos/shiftdesk-app-icon.svg` — a white exam table under a green
 * EKG pulse on a navy rounded square), not a redrawn stand-in.
 *
 * It's multi-color and carries its own fills, so per the design system's
 * Logos README it's rendered via `<img>`, never `currentColor`.
 */
export function ShiftDeskMark({ className }: { className?: string }) {
  return (
    <img
      src="/logos/shiftdesk-app-icon.svg"
      alt=""
      aria-hidden="true"
      className={cn("size-8", className)}
    />
  );
}

export function ShiftDeskWordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <ShiftDeskMark className="size-8" />
      <img
        src="/logos/shiftdesk-wordmark.svg"
        alt="ShiftDesk"
        className="h-5 w-auto"
      />
    </span>
  );
}
