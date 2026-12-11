"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";
import { correctAttendanceAction } from "@/lib/timesheets/actions";

export function CorrectionForm({
  shiftId,
  actualIn,
  actualOut,
  requireReason,
  returnTo,
}: {
  shiftId: string;
  actualIn: string;
  actualOut: string;
  /** True once this shift already has a recorded time — changing it needs a reason. */
  requireReason: boolean;
  returnTo: string;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    correctAttendanceAction.bind(null, shiftId),
    null,
  );
  const failed = state && !state.ok ? state : null;
  const err = (n: string) => failed?.fields?.[n];

  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <input type="hidden" name="returnTo" value={returnTo} />
      {failed?.values?.confirmFar ? <input type="hidden" name="confirmFar" value="1" /> : null}
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <Field label="Actual check-in" error={err("actualIn")}>
            {(p) => <Input {...p} type="time" name="actualIn" defaultValue={failed?.values?.actualIn ?? actualIn} disabled={isPending} />}
          </Field>
          <Field label="Actual check-out" hint="Earlier than check-in = next day." error={err("actualOut")}>
            {(p) => <Input {...p} type="time" name="actualOut" defaultValue={failed?.values?.actualOut ?? actualOut} disabled={isPending} />}
          </Field>
          <Field
            label="Reason"
            required={requireReason}
            hint={requireReason ? "Required: this shift already has a time on record." : "Optional for a first entry."}
            error={err("reason")}
            className="sm:col-span-2"
          >
            {(p) => (
              <Textarea
                {...p}
                name="reason"
                rows={2}
                placeholder="e.g. Reception wrote down 9:05, keying it in now."
                defaultValue={failed?.values?.reason ?? ""}
                disabled={isPending}
              />
            )}
          </Field>
        </CardContent>
      </Card>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Button type="submit" name="intent" value="missed" variant="ghost" className="text-destructive hover:text-destructive sm:mr-auto" disabled={isPending}>
          Mark as missed (unpaid)
        </Button>
        <Button asChild variant="outline" disabled={isPending}>
          <Link href={returnTo}>Cancel</Link>
        </Button>
        <Button type="submit" name="intent" value="save" disabled={isPending}>
          {isPending ? "Saving…" : "Save times"}
        </Button>
      </div>
    </form>
  );
}
