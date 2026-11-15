"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { WEEKDAYS } from "@/lib/dates";
import type { FormState } from "@/lib/forms";
import { saveTemplateAction } from "@/lib/schedule/actions";
import type { BranchOption, TemplateDoctor } from "@/lib/schedule/data";

/** Monday first, the way rosters are read; values stay Postgres day numbers. */
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export function TemplateForm({
  doctor,
  branches,
  returnTo,
}: {
  doctor: TemplateDoctor;
  branches: BranchOption[];
  returnTo: string;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    saveTemplateAction.bind(null, doctor.id),
    null,
  );
  const failed = state && !state.ok ? state : null;
  const echoed = failed?.values;
  const err = (name: string) => failed?.fields?.[name];

  const fallbackBranch = doctor.homeBranchId ?? branches[0]?.id ?? "";
  const [off, setOff] = useState<boolean[]>(() =>
    WEEKDAYS.map((_, dow) => (echoed ? echoed[`d${dow}_off`] === "on" : (doctor.days[dow]?.isWeeklyOff ?? dow === 0))),
  );

  const value = (dow: number, field: "branch" | "start" | "end") => {
    const name = `d${dow}_${field}`;
    if (echoed?.[name] !== undefined) return echoed[name];
    const day = doctor.days[dow];
    if (field === "branch") return day?.branchId ?? fallbackBranch;
    if (field === "start") return day?.start ?? "09:00";
    return day?.end ?? "17:00";
  };

  // Copy Monday's hours to every other working day: the common case. The
  // inputs are uncontrolled, so this writes straight into them.
  const copyMonday = (form: HTMLFormElement | null) => {
    if (!form) return;
    const field = (n: string) => form.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement | null;
    for (const dow of [0, 2, 3, 4, 5, 6]) {
      for (const part of ["branch", "start", "end"]) {
        const target = field(`d${dow}_${part}`);
        const source = field(`d1_${part}`);
        if (target && source) target.value = source.value;
      }
    }
  };

  return (
    <form action={formAction} key={failed ? JSON.stringify(echoed) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <input type="hidden" name="returnTo" value={returnTo} />

      <Card>
        <CardContent className="flex flex-col divide-y p-0">
          {ORDER.map((dow) => (
            <fieldset key={dow} disabled={isPending} className="grid items-center gap-3 px-4 py-3 sm:grid-cols-[7rem_6rem_1fr_7rem_7rem]">
              <legend className="sr-only">{WEEKDAYS[dow]}</legend>
              <span className="text-sm font-medium" aria-hidden>
                {WEEKDAYS[dow]}
              </span>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name={`d${dow}_off`}
                  checked={off[dow]}
                  onChange={(e) => setOff((o) => o.map((v, i) => (i === dow ? e.target.checked : v)))}
                  className="size-4 accent-primary"
                />
                Off
              </label>
              {off[dow] ? (
                <span className="text-sm text-muted-foreground sm:col-span-3">Weekly off</span>
              ) : (
                <>
                  <Select
                    name={`d${dow}_branch`}
                    defaultValue={value(dow, "branch")}
                    aria-label={`${WEEKDAYS[dow]} branch`}
                    aria-invalid={err(`d${dow}_branch`) ? true : undefined}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                  <Input
                    type="time"
                    name={`d${dow}_start`}
                    defaultValue={value(dow, "start")}
                    aria-label={`${WEEKDAYS[dow]} start`}
                    aria-invalid={err(`d${dow}_start`) ? true : undefined}
                  />
                  <Input
                    type="time"
                    name={`d${dow}_end`}
                    defaultValue={value(dow, "end")}
                    aria-label={`${WEEKDAYS[dow]} end`}
                    aria-invalid={err(`d${dow}_end`) ? true : undefined}
                  />
                </>
              )}
              {[err(`d${dow}_branch`), err(`d${dow}_start`), err(`d${dow}_end`)].filter(Boolean).map((m) => (
                <p key={m} className="text-xs text-destructive sm:col-span-5">
                  {m}
                </p>
              ))}
            </fieldset>
          ))}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        An end time earlier than the start runs past midnight (a night shift).
      </p>

      <label className="flex cursor-pointer items-center gap-3 text-sm font-medium">
        <input type="checkbox" name="isActive" defaultChecked={echoed ? echoed.isActive === "on" : doctor.templateActive} className="size-4 accent-primary" />
        Use this template when filling the roster
      </label>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        <Button
          type="button"
          variant="ghost"
          className="sm:mr-auto"
          disabled={isPending || off[1]}
          onClick={(e) => copyMonday(e.currentTarget.form)}
        >
          Copy Monday to the other working days
        </Button>
        <Button asChild variant="outline" disabled={isPending}>
          <Link href={returnTo}>Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending || branches.length === 0}>
          {isPending ? "Saving…" : "Save template"}
        </Button>
      </div>
    </form>
  );
}
