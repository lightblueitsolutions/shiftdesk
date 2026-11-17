"use client";

import { Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { DeleteResult } from "@/lib/masters/delete-actions";

const COUNTDOWN_SECONDS = 10;

/**
 * Edit link plus a delete button whose confirm stays disabled for 10
 * seconds, so a delete is never one stray click.
 */
export function RowActions({
  editHref,
  name,
  onDelete,
}: {
  editHref: string;
  name: string;
  onDelete?: () => Promise<DeleteResult>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [left, setLeft] = useState(COUNTDOWN_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!open || left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [open, left]);

  function openDialog() {
    setError(null);
    setLeft(COUNTDOWN_SECONDS);
    setOpen(true);
  }

  function confirm() {
    if (!onDelete) return;
    startTransition(async () => {
      const result = await onDelete();
      if (result.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <Button asChild variant="ghost" size="icon" aria-label={`Edit ${name}`} title="Edit">
        <Link href={editHref}>
          <Pencil className="size-4" />
        </Link>
      </Button>
      {onDelete ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Delete ${name}`}
          title="Delete"
          onClick={openDialog}
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </Button>
      ) : null}

      {open ? (
        <div role="dialog" aria-modal="true" aria-labelledby="delete-title" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl border bg-card p-5 text-left shadow-lg">
            <h2 id="delete-title" className="font-heading text-lg font-semibold">
              Delete {name}?
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">This can&apos;t be undone.</p>
            {error ? (
              <p role="alert" className="mt-3 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isPending}>
                Cancel
              </Button>
              <Button type="button" variant="destructive" onClick={confirm} disabled={left > 0 || isPending}>
                {isPending ? "Deleting…" : left > 0 ? `Confirm (${left})` : "Confirm"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
