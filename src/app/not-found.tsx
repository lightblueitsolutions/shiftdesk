import Link from "next/link";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-primary/10 via-background to-background px-4 py-12 text-center">
      {/* React hoists this into <head>, so a 404 no longer keeps the previous tab's title (audit 2.20). */}
      <title>Page not found · ShiftDesk</title>
      <ShiftDeskMark className="size-10" />
      <div className="flex flex-col gap-2">
        <p className="font-mono text-sm font-medium text-muted-foreground">
          404
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Page not found
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          The page you were looking for has moved, or you may not have access
          to it.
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
