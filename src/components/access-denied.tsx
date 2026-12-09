import Link from "next/link";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { Button } from "@/components/ui/button";

/**
 * Rendered in place of a page's own content when the signed-in user is
 * missing the permission that page needs. Distinct from `notFound()`: that
 * stays for a record that genuinely doesn't exist, or one outside the
 * caller's tenant (which must still look like not-found, never reveal it
 * exists elsewhere). This is for "you're signed in, this exists, you can't
 * use it" — so it says that, instead of looking like a broken link.
 */
export function AccessDenied() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-destructive/10 via-background to-background px-4 py-12 text-center">
      <ShiftDeskMark className="size-10" />
      <div className="flex flex-col gap-2">
        <p className="font-mono text-sm font-medium text-muted-foreground">
          403
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Access denied
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          You do not have permission to perform this action.
        </p>
      </div>

      <Button asChild>
        <Link href="/app">Back to ShiftDesk</Link>
      </Button>

      <div className="flex flex-col gap-2">
        <SupportLink />
      </div>
    </main>
  );
}
