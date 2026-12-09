"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CountdownConfirm } from "@/components/ui/countdown-confirm";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { WEEKDAYS } from "@/lib/dates";
import type { FormState } from "@/lib/forms";
import type { BranchOption, DoctorOption } from "@/lib/schedule/data";
import { deletePresetAction, savePresetAction } from "@/lib/schedule/preset-actions";
import type { Preset } from "@/lib/schedule/presets";

export function PresetForm({ preset, branches, doctors }: { preset: Preset | null; branches: BranchOption[]; doctors: DoctorOption[] }) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(savePresetAction.bind(null, preset?.id ?? null), null);
  const failed = state && !state.ok ? state : null;
  const echoed = failed?.values;
  const err = (n: string) => failed?.fields?.[n];

  const [branchId, setBranchId] = useState(echoed?.branchId ?? preset?.branchId ?? branches[0]?.id ?? "");
  const [off, setOff] = useState<boolean[]>(() =>
    WEEKDAYS.map((_, i) => (echoed ? echoed[`d${i}_off`] === "on" : (preset?.days[i]?.off ?? i === 0))),
  );
  const [rotating, setRotating] = useState(echoed ? echoed.rotating === "on" : !!preset?.week2Off);
  const ticked = new Set(echoed ? (echoed.doctorIds ?? "").split(",").filter(Boolean) : (preset?.doctorIds ?? []));
  const atBranch = doctors.filter((d) => d.branchIds.includes(branchId));

  return (
    <div className="flex flex-col gap-4">
      <form action={formAction} className="flex flex-col gap-6">
        {failed ? <FormError>{failed.error}</FormError> : null}
        <Card>
          <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
            <Field label="Template name" required error={err("name")}>
              {(p) => <Input {...p} name="name" maxLength={80} placeholder="Morning shift" defaultValue={echoed?.name ?? preset?.name ?? ""} required />}
            </Field>
            <Field label="Branch" required error={err("branchId")}>
              {(p) => (
                <Select {...p} name="branchId" value={branchId} onChange={(e) => setBranchId(e.target.value)} required>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <label className="flex items-center gap-3 text-sm font-medium sm:col-span-2">
              <input type="checkbox" name="isActive" defaultChecked={echoed ? echoed.isActive === "on" : (preset?.isActive ?? true)} className="size-4 accent-primary" />
              Active
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2">Timing (Sunday to Saturday)</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col divide-y">
            {WEEKDAYS.map((day, i) => (
              <div key={day} className="grid grid-cols-[6rem_1fr] items-center gap-3 py-2.5 sm:grid-cols-[7rem_6rem_1fr_1fr]">
                <span className="text-sm font-medium">{day}</span>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name={`d${i}_off`}
                    checked={off[i]}
                    onChange={(e) => setOff((o) => o.map((v, j) => (j === i ? e.target.checked : v)))}
                    className="size-4 accent-primary"
                  />
                  Off
                </label>
                {off[i] ? (
                  <span className="col-span-2 text-sm text-muted-foreground sm:col-span-2">Weekly off</span>
                ) : (
                  <>
                    <Input type="time" name={`d${i}_start`} aria-label={`${day} start`} aria-invalid={!!err(`d${i}_start`)} defaultValue={echoed?.[`d${i}_start`] ?? preset?.days[i]?.start ?? "09:00"} />
                    <Input type="time" name={`d${i}_end`} aria-label={`${day} end`} aria-invalid={!!err(`d${i}_end`)} defaultValue={echoed?.[`d${i}_end`] ?? preset?.days[i]?.end ?? "17:00"} />
                  </>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2">Rotating shift</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <label className="flex items-center gap-3 text-sm font-medium">
              <input type="checkbox" name="rotating" checked={rotating} onChange={(e) => setRotating(e.target.checked)} className="size-4 accent-primary" />
              Alternate off days every other week (week 1, week 2, week 1, …)
            </label>
            {rotating ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Week 1 uses the off days ticked above. Pick week 2&apos;s off days here; on its working days the doctor keeps that day&apos;s timing.
                </p>
                <div className="flex flex-col gap-2">
                  <span className="text-sm font-medium">Week 2 off days</span>
                  <div className="flex flex-wrap gap-3">
                    {WEEKDAYS.map((day, i) => (
                      <label key={day} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          name={`w2_${i}_off`}
                          defaultChecked={echoed ? echoed[`w2_${i}_off`] === "on" : (preset?.week2Off ?? []).includes(i)}
                          className="size-4 accent-primary"
                        />
                        {day.slice(0, 3)}
                      </label>
                    ))}
                  </div>
                  {err("week2") ? <p className="text-sm text-destructive">{err("week2")}</p> : null}
                </div>
                <Field label="Week 1 starts in the week of" required hint="Any date in that week; it counts from that Sunday." error={err("cycleAnchor")}>
                  {(p) => <Input {...p} type="date" name="cycleAnchor" defaultValue={echoed?.cycleAnchor ?? preset?.cycleAnchor ?? ""} className="w-48" />}
                </Field>
              </>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle as="h2">Doctors on this default shift</CardTitle>
          </CardHeader>
          <CardContent>
            {atBranch.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {atBranch.map((d) => (
                  <label key={d.id} className="flex items-center gap-3 text-sm">
                    <input type="checkbox" name="doctorIds" value={d.id} defaultChecked={ticked.has(d.id)} className="size-4 accent-primary" />
                    {d.name}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No active doctors work at this branch yet.</p>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="outline">
            <Link href="/app/schedule/presets">Cancel</Link>
          </Button>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Save default shift"}
          </Button>
        </div>
      </form>
      {preset ? (
        <div>
          <CountdownConfirm
            variant="destructive"
            label="Delete default shift"
            title={`Delete ${preset.name}?`}
            body="Doctors keep their current weekly pattern; only the default shift is removed. This can't be undone."
            action={async () => {
              const r = await deletePresetAction(preset.id);
              if (r.ok) router.push("/app/schedule/presets");
              return r;
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
