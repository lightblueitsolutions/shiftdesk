"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SupportLink } from "@/components/brand/support-link";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-gradient-to-b from-destructive/10 via-background to-background px-4 py-12 text-center">
      <ShiftDeskMark className="size-10" />
      <div className="flex flex-col gap-2">
        <p className="font-mono text-sm font-medium text-muted-foreground">
          500
        </p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Something went wrong
        </h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          The error has been recorded. Trying again often works; if it does
          not, quote the reference below to support.
        </p>
        {error.digest ? (
          <p className="font-mono text-xs text-muted-foreground">
            Reference {error.digest}
          </p>
        ) : null}
      </div>

      <Button onClick={reset}>Try again</Button>

      <div className="flex flex-col gap-2">
        <SupportLink />
      </div>
    </main>
  );
}
