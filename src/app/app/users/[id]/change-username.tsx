"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { FormState } from "@/lib/forms";
import { changeUsernameAction } from "@/lib/users/actions";

export function ChangeUsername({ userId, username }: { userId: string; username: string }) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    changeUsernameAction.bind(null, userId),
    null,
  );
  const failed = state && !state.ok ? state : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Change username</CardTitle>
        <CardDescription>What they type to sign in. They will need to be told the new one.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="flex flex-col gap-4 sm:flex-row sm:items-end">
          <Field
            label="Username"
            required
            hint="Letters, numbers, dots, dashes and underscores."
            error={failed?.fields?.username}
            className="flex-1"
          >
            {(p) => (
              <Input
                {...p}
                name="username"
                defaultValue={failed?.values?.username ?? username}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                disabled={isPending}
              />
            )}
          </Field>
          <Button type="submit" variant="outline" disabled={isPending}>
            {isPending ? "Saving…" : "Change username"}
          </Button>
        </form>
        <div className="mt-3">
          {failed && !failed.fields ? <FormError>{failed.error}</FormError> : null}
          {state?.ok ? <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">{state.message}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}
