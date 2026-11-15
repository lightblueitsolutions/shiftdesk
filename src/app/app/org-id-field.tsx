"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/**
 * Read-only by design (Product Blueprint §2): muted background, no focus
 * ring, no edit affordance, so the field looks as permanent as it is.
 */
export function OrgIdField({ orgId }: { orgId: number }) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <span
        title="Your unique Organisation ID. This cannot be changed."
        className="flex-1 rounded-md border bg-muted px-3 py-2 font-mono text-sm text-muted-foreground"
      >
        {orgId}
      </span>
      <button
        type="button"
        aria-label="Copy Organisation ID"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(String(orgId));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            // Clipboard access can be refused; the number is on screen anyway.
          }
        }}
        className="rounded-md border p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground"
      >
        {copied ? (
          <Check className="size-4 text-success" />
        ) : (
          <Copy className="size-4" />
        )}
      </button>
    </div>
  );
}
