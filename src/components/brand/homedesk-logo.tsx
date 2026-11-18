import { cn } from "@/lib/utils";

/**
 * HomeDesk's app icon (`public/logos/homedesk-app-icon.svg` — a white house
 * with a plus under its roofline, on a green gradient rounded square), as
 * supplied by Ibrahim. Multi-color, so rendered via `<img>` like
 * `ShiftDeskMark`, never `currentColor`.
 */
export function HomeDeskMark({ className }: { className?: string }) {
  return (
    <img
      src="/logos/homedesk-app-icon.svg"
      alt=""
      aria-hidden="true"
      className={cn("size-8", className)}
    />
  );
}
