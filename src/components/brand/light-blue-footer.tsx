import { COMPANY_NAME, COMPANY_URL } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * The attribution every Light Blue product carries (Product Blueprint §1).
 */
export function LightBlueFooter({ className }: { className?: string }) {
  return (
    <p className={cn("text-center text-xs uppercase tracking-wide text-muted-foreground", className)}>
      A product of{" "}
      <a
        href={COMPANY_URL}
        target="_blank"
        rel="noreferrer"
        className="font-semibold text-foreground/70 underline-offset-4 hover:text-foreground hover:underline"
      >
        {COMPANY_NAME}
      </a>
    </p>
  );
}
