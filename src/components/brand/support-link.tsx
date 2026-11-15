import { SUPPORT_EMAIL } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** The shared help pattern from Product Blueprint §1. */
export function SupportLink({ className }: { className?: string }) {
  return (
    <p className={cn("text-center text-xs text-muted-foreground", className)}>
      Need help? Contact{" "}
      <a
        href={`mailto:${SUPPORT_EMAIL}`}
        className="font-medium text-foreground/70 underline-offset-4 hover:text-foreground hover:underline"
      >
        {SUPPORT_EMAIL}
      </a>
    </p>
  );
}
