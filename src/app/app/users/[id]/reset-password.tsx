"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/forms";
import { resetPasswordAction } from "@/lib/users/actions";

export function ResetPassword({ userId }: { userId: string }) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    resetPasswordAction.bind(null, userId),
    null,
  );
  const failed = state && !state.ok ? state : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Reset password</CardTitle>
        <CardDescription>
          Set a temporary password. They will be made to choose their own when they next sign in.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <Field label="Temporary password" error={failed?.fields?.password} className="flex-1">
            {(p) => <Input {...p} name="password" type="text" autoComplete="off" spellCheck={false} required disabled={isPending} />}
          </Field>
          <Button type="submit" variant="outline" disabled={isPending}>
            {isPending ? "Resetting…" : "Reset password"}
          </Button>
        </form>
        <div className="mt-3">
          {failed && !failed.fields ? <FormError>{failed.error}</FormError> : null}
          {state?.ok ? (
            <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{state.message}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
