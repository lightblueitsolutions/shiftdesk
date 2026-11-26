"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * A submit button for a bulk action that asks once before it runs and shows
 * progress while it does (Demo audit B-11: Copy last week and Publish ran
 * instantly on one click, with no confirmation and ~5 s of no feedback).
 * Must sit inside the <form> it submits.
 */
export function ConfirmSubmit({
  children,
  question,
  confirmLabel,
  pendingLabel,
  variant = "default",
  disabled,
}: {
  children: React.ReactNode;
  /** What will happen, in one sentence. */
  question: React.ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  variant?: "default" | "outline";
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const { pending } = useFormStatus();

  if (pending) {
    return (
      <Button type="button" variant={variant} disabled>
        <Loader2 className="animate-spin" />
        {pendingLabel}
      </Button>
    );
  }
  if (!asking) {
    return (
      <Button type="button" variant={variant} disabled={disabled} onClick={() => setAsking(true)}>
        {children}
      </Button>
    );
  }
  return (
    <div role="alertdialog" className="flex flex-wrap items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
      <span>{question}</span>
      <Button type="submit" size="sm">
        {confirmLabel}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </div>
  );
}
