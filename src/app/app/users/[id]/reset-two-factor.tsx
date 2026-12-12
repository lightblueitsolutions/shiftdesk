"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FormError } from "@/components/ui/field";
import { resetTwoFactorAction } from "@/lib/users/actions";

export function ResetTwoFactor({ userId }: { userId: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const reset = () => {
    startTransition(async () => {
      const result = await resetTwoFactorAction(userId);
      if (result.ok) {
        setMessage(result.message ?? "Two-factor authentication reset.");
        setError(null);
      } else {
        setError(result.error);
        setMessage(null);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Two-factor authentication</CardTitle>
        <CardDescription>Clear their authenticator app setup and backup codes — for a lost phone, or a clean slate.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Button type="button" variant="outline" onClick={reset} disabled={isPending} className="self-start">
          {isPending ? "Resetting…" : "Reset their two-factor setup"}
        </Button>
        {message ? <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{message}</p> : null}
        {error ? <FormError>{error}</FormError> : null}
      </CardContent>
    </Card>
  );
}
