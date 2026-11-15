"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";
import { postOfferAction, requestSwapAction } from "@/lib/requests/actions";

export function SwapForm({
  shiftId,
  options,
  approvals,
}: {
  shiftId: string;
  options: { group: string; items: { value: string; label: string }[] }[];
  approvals: string;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(requestSwapAction, null);
  const failed = state && !state.ok ? state : null;
  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <input type="hidden" name="shiftId" value={shiftId} />
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <Field label="Who takes this shift" required error={failed?.fields?.counterparty} hint="Only Permanent doctors assigned to this branch are listed.">
            {(p) => (
              <Select {...p} name="counterparty" defaultValue={failed?.values?.counterparty ?? ""} disabled={isPending}>
                <option value="">Choose</option>
                {options.map((g) => (
                  <optgroup key={g.group} label={g.group}>
                    {g.items.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Note">
            {(p) => <Textarea {...p} name="note" rows={2} maxLength={500} defaultValue={failed?.values?.note ?? ""} disabled={isPending} />}
          </Field>
          <p className="text-sm text-muted-foreground">{approvals}</p>
        </CardContent>
      </Card>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" disabled={isPending}>
          <Link href="/app/requests">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Raising…" : "Raise swap"}
        </Button>
      </div>
    </form>
  );
}

export function OfferForm({ shiftId }: { shiftId: string }) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(postOfferAction, null);
  const failed = state && !state.ok ? state : null;
  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <input type="hidden" name="shiftId" value={shiftId} />
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <Field label="Note for doctors">
            {(p) => <Textarea {...p} name="note" rows={2} maxLength={500} defaultValue={failed?.values?.note ?? ""} disabled={isPending} />}
          </Field>
          <p className="text-sm text-muted-foreground">
            The offer stays open until the shift starts. The first valid claim wins, and the shift moves once an approver confirms it.
          </p>
        </CardContent>
      </Card>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" disabled={isPending}>
          <Link href="/app/requests?view=offers">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Posting…" : "Offer shift"}
        </Button>
      </div>
    </form>
  );
}
