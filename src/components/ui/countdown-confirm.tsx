"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

/**
 * A button that opens a confirm dialog whose Confirm stays locked for
 * `seconds`, so an outward or hard-to-undo step is never one stray click.
 */
export function CountdownConfirm({
  label,
  title,
  body,
  seconds = 10,
  confirmLabel = "Confirm",
  variant = "default",
  action,
}: {
  label: React.ReactNode;
  title: string;
  body: React.ReactNode;
  seconds?: number;
  confirmLabel?: string;
  variant?: "default" | "outline" | "destructive";
  action: () => Promise<ActionResult>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(seconds);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open || left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [open, left]);

  function confirm() {
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setOpen(false);
        router.refresh();
      } else setError(result.error);
    });
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        onClick={() => {
          setError(null);
          setLeft(seconds);
          setOpen(true);
        }}
      >
        {label}
      </Button>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl border bg-card p-5 text-left shadow-lg">
            <h2 className="font-heading text-lg font-semibold">{title}</h2>
            <div className="mt-1.5 text-sm text-muted-foreground">{body}</div>
            {error ? (
              <p role="alert" className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
                Cancel
              </Button>
              <Button type="button" variant={variant === "destructive" ? "destructive" : "default"} onClick={confirm} disabled={left > 0 || isPending}>
                {isPending ? "Working…" : left > 0 ? `${confirmLabel} (${left})` : confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
