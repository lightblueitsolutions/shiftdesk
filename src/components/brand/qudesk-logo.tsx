import { cn } from "@/lib/utils";

/**
 * QuDesk's app icon (`public/logos/qudesk-app-icon.svg` — a white "S"-shaped
 * stroke on an indigo rounded square), as supplied by Ibrahim. Multi-color,
 * so rendered via `<img>` like `HomeDeskMark`, never `currentColor`.
 */
export function QuDeskMark({ className }: { className?: string }) {
  return (
    <img
      src="/logos/qudesk-app-icon.svg"
      alt=""
      aria-hidden="true"
      className={cn("size-8", className)}
    />
  );
}
