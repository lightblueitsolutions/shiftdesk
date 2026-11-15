"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";
import { submitRegularisationAction } from "@/lib/regularisation/actions";
import type { RegularisableShift } from "@/lib/regularisation/data";

const day = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function RegularisationForm({
  shifts,
  preset,
  showDoctor,
}: {
  shifts: RegularisableShift[];
  preset: string;
  showDoctor: boolean;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(submitRegularisationAction, null);
  const failed = state && !state.ok ? state : null;
  const v = failed?.values ?? {};
  const err = (n: string) => failed?.fields?.[n];
  const initial = v.shiftId ?? (shifts.some((s) => s.id === preset) ? preset : shifts[0].id);
  const [shiftId, setShiftId] = useState(initial);
  const chosen = shifts.find((s) => s.id === shiftId);

  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <Field label="Shift" required error={err("shiftId")} className="sm:col-span-2">
            {(p) => (
              <Select {...p} name="shiftId" defaultValue={initial} onChange={(e) => setShiftId(e.target.value)} disabled={isPending}>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {showDoctor ? `${s.doctorName} · ` : ""}
                    {day(s.date)} · {s.start.slice(0, 5)}–{s.end.slice(0, 5)} · {s.branchName}
                    {s.status === "missed" ? " (marked missed)" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Started at" required error={err("in")}>
            {(p) => <Input {...p} type="time" name="in" defaultValue={v.in ?? chosen?.start.slice(0, 5) ?? ""} disabled={isPending} />}
          </Field>
          <Field label="Finished at" required error={err("out")} hint="A time before the start counts as the next day.">
            {(p) => <Input {...p} type="time" name="out" defaultValue={v.out ?? chosen?.end.slice(0, 5) ?? ""} disabled={isPending} />}
          </Field>
          <Field label="Why was the check-in missed?" required error={err("reason")} className="sm:col-span-2">
            {(p) => <Textarea {...p} name="reason" rows={3} maxLength={500} defaultValue={v.reason ?? ""} disabled={isPending} />}
          </Field>
        </CardContent>
      </Card>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" disabled={isPending}>
          <Link href="/app/regularisation">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Submitting…" : "Submit for approval"}
        </Button>
      </div>
    </form>
  );
}
