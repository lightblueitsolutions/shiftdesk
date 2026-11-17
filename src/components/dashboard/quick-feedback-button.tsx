"use client";

import { MessageSquarePlus } from "lucide-react";
import { useEffect, useState } from "react";

import { FeedbackForm } from "@/app/app/feedback/new/feedback-form";
import { Button } from "@/components/ui/button";
import { createQuickFeedbackAction } from "@/lib/feedback/actions";
import { cn } from "@/lib/utils";

type Kind = "complaint" | "review";

/**
 * Persistent "Log a complaint or review" entry point on the dashboard. Opens
 * an in-page panel rather than navigating to /app/feedback/new, so choosing
 * a doctor and logging the entry never leaves the dashboard.
 */
export function QuickFeedbackButton({
  targets,
  categories,
}: {
  targets: { doctorId: string; doctorName: string; branchId: string; branchName: string }[];
  categories: Record<Kind, string[]>;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <MessageSquarePlus className="size-4" />
        Log a complaint or review
      </Button>

      {/* Stays mounted so the close transition runs; `inert` keeps a closed panel out of the tab order. */}
      <div inert={!open} className={cn("fixed inset-0 z-50", open ? "pointer-events-auto" : "pointer-events-none")}>
        <button
          type="button"
          aria-label="Close"
          onClick={() => setOpen(false)}
          className={cn("absolute inset-0 bg-foreground/40 transition-opacity", open ? "opacity-100" : "opacity-0")}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Log a complaint or review"
          className={cn(
            "absolute inset-x-4 top-12 mx-auto max-w-2xl rounded-lg border bg-card p-4 shadow-[var(--shadow-popover)] transition-opacity sm:p-6",
            open ? "opacity-100" : "opacity-0",
          )}
        >
          <h2 className="mb-4 font-heading text-lg font-semibold">Log a complaint or review</h2>
          {open ? (
            <FeedbackForm
              targets={targets}
              categories={categories}
              kind="complaint"
              action={createQuickFeedbackAction}
              onCancel={() => setOpen(false)}
            />
          ) : null}
        </div>
      </div>
    </>
  );
}
