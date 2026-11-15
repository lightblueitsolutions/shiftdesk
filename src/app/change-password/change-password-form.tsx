"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { changePasswordAction } from "@/lib/auth/change-password";
import type { FormState } from "@/lib/forms";

export function ChangePasswordForm() {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    changePasswordAction,
    null,
  );
  const failed = state && !state.ok ? state : null;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      {failed ? <FormError>{failed.error}</FormError> : null}

      <Field label="New password" hint="At least 8 characters, with a letter and a number." error={failed?.fields?.password}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="new-password" required disabled={isPending} />}
      </Field>

      <Field label="Confirm new password" error={failed?.fields?.confirm}>
        {(p) => <Input {...p} name="confirm" type="password" autoComplete="new-password" required disabled={isPending} />}
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={isPending}>
        {isPending ? "Saving…" : "Set password and continue"}
      </Button>
    </form>
  );
}
