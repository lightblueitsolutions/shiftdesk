import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * The heading every module page opens with: the page's <h1>, an optional line
 * of explanation, an optional back link, and room on the right for the one
 * action the page is about.
 */
export function PageHeader({
  title,
  description,
  backTo,
  backLabel,
  actions,
  className,
}: {
  title: string;
  description?: string;
  backTo?: string;
  backLabel?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {backTo ? (
        <Link
          href={backTo}
          className="inline-flex w-fit items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
          {backLabel ?? "Back"}
        </Link>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {title}
          </h1>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

/** Shown in place of a table when there is genuinely nothing yet. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      {action}
    </div>
  );
}

/**
 * A small status pill. Status is always a tint-plus-text pair, never color
 * alone, so it reads without color: on-duty/active = green tint, pending =
 * amber, overdue/rejected = red, off/inactive = neutral. `positive` never
 * uses `green` itself as text — that fails contrast; it uses `success-ink`.
 */
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "positive" | "warning" | "danger";
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "micro inline-flex items-center rounded-full px-2.5 py-0.5",
        tone === "neutral" && "bg-[var(--neutral-bg)] text-[var(--ink-soft)]",
        tone === "positive" && "bg-[var(--green-bg)] text-[var(--success-ink)]",
        tone === "warning" && "bg-[var(--amber-bg)] text-[var(--amber)]",
        tone === "danger" && "bg-[var(--red-bg)] text-[var(--red)]",
      )}
    >
      {children}
    </span>
  );
}
