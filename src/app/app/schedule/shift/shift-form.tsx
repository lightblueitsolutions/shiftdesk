"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { FormState } from "@/lib/forms";
import { deleteShiftAction, saveShiftAction } from "@/lib/schedule/actions";
import type { BranchOption, ShiftDetail } from "@/lib/schedule/data";

export function ShiftForm({
  shift,
  branches,
  returnTo,
}: {
  shift: ShiftDetail;
  branches: BranchOption[];
  returnTo: string;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    saveShiftAction.bind(null, shift.id, shift.doctorId, shift.date),
    null,
  );
  const failed = state && !state.ok ? state : null;
  const echoed = failed?.values;
  const err = (name: string) => failed?.fields?.[name];
  const val = (name: string, stored: string | null) => echoed?.[name] ?? stored ?? "";

  const [dayType, setDayType] = useState(echoed?.dayType ?? (shift.dayType === "leave" ? "working" : shift.dayType));
  const working = dayType === "working";

  return (
    <div className="flex flex-col gap-4">
      <form action={formAction} key={failed ? JSON.stringify(echoed) : "initial"} className="flex flex-col gap-6">
        {failed ? <FormError>{failed.error}</FormError> : null}
        <input type="hidden" name="returnTo" value={returnTo} />

        <Card>
          <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
            <Field label="This day is" className="sm:col-span-2">
              {(p) => (
                <Select {...p} name="dayType" value={dayType} onChange={(e) => setDayType(e.target.value)} disabled={isPending}>
                  <option value="working">Working</option>
                  <option value="off_day">Off (one-off)</option>
                  <option value="weekly_off">Weekly off</option>
                </Select>
              )}
            </Field>
            {working ? (
              <>
                <Field label="Branch" required error={err("branchId")} className="sm:col-span-2">
                  {(p) => (
                    <Select {...p} name="branchId" defaultValue={val("branchId", shift.branchId)} required disabled={isPending}>
                      <option value="">Choose a branch</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Start" required error={err("start")}>
                  {(p) => <Input {...p} type="time" name="start" defaultValue={val("start", shift.start ?? "09:00")} required disabled={isPending} />}
                </Field>
                <Field label="End" required hint="Earlier than start = runs past midnight." error={err("end")}>
                  {(p) => <Input {...p} type="time" name="end" defaultValue={val("end", shift.end ?? "17:00")} required disabled={isPending} />}
                </Field>
              </>
            ) : null}
            <Field label="Note" hint="Optional. Shown on the roster." className="sm:col-span-2">
              {(p) => <Input {...p} name="note" maxLength={300} defaultValue={val("note", shift.note)} disabled={isPending} />}
            </Field>
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="outline" disabled={isPending}>
            <Link href={returnTo}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Save as draft"}
          </Button>
        </div>
      </form>

      {shift.id ? (
        <form action={deleteShiftAction.bind(null, shift.id)} className="flex justify-start">
          <input type="hidden" name="returnTo" value={returnTo} />
          <Button type="submit" variant="ghost" className="text-destructive hover:text-destructive" disabled={isPending}>
            Remove from roster
          </Button>
        </form>
      ) : null}
    </div>
  );
}
