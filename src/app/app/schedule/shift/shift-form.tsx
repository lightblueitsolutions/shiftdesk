"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatTime } from "@/lib/dates";
import type { FormState } from "@/lib/forms";
import { removeShiftAction, saveShiftAction } from "@/lib/schedule/actions";
import type { BranchOption, DoctorOption, ShiftDetail, Timing } from "@/lib/schedule/data";

/**
 * Edits one doctor-day, or (with no `shift`) adds a shift from scratch:
 * date, branch, timing, then doctor.
 */
export function ShiftForm({
  shift,
  branches,
  doctors,
  timings,
  defaultDate,
  returnTo,
  canEdit = true,
}: {
  shift: ShiftDetail | null;
  branches: BranchOption[];
  doctors?: DoctorOption[];
  timings: Timing[];
  defaultDate?: string;
  returnTo: string;
  /** False when the shift is published and this user lacks the right to change it. Fields and remove stay disabled. */
  canEdit?: boolean;
}) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    saveShiftAction.bind(null, shift?.id ?? null, shift?.doctorId ?? null, shift?.date ?? null),
    null,
  );
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  async function onRemove() {
    if (!shift?.id || removing) return;
    setRemoving(true);
    setRemoveError(null);
    const result = await removeShiftAction(shift.id);
    setRemoving(false);
    if (result.ok) router.push(returnTo);
    else setRemoveError(result.error);
  }
  const failed = state && !state.ok ? state : null;
  const echoed = failed?.values;
  const err = (name: string) => failed?.fields?.[name];
  const val = (name: string, stored: string | null | undefined) => echoed?.[name] ?? stored ?? "";

  const isNew = !shift;
  const [dayType, setDayType] = useState(echoed?.dayType ?? (shift && shift.dayType !== "leave" ? shift.dayType : "working"));
  const [branchId, setBranchId] = useState(val("branchId", shift?.branchId ?? branches[0]?.id));
  const [start, setStart] = useState(val("start", shift?.start ?? "09:00"));
  const [end, setEnd] = useState(val("end", shift?.end ?? "17:00"));
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const working = dayType === "working";
  const askSame = failed?.confirm === "same-shift" && dismissed !== state;
  const locked = !canEdit;

  const branchTimings = timings.filter((t) => t.branchId === branchId);
  const branchDoctors = (doctors ?? []).filter((d) => !branchId || d.branchIds.includes(branchId));

  return (
    <div className="flex flex-col gap-4">
      <form ref={formRef} action={formAction} className="flex flex-col gap-6">
        {failed && failed.confirm !== "same-shift" ? <FormError>{failed.error}</FormError> : null}
        {locked ? (
          <FormError>
            This shift is published and you don&apos;t hold the &quot;Edit a published shift&quot; role access, so it can&apos;t be changed or removed here.
          </FormError>
        ) : null}
        <input type="hidden" name="returnTo" value={returnTo} />
        <input ref={confirmRef} type="hidden" name="confirmSame" defaultValue="" />

        <Card>
          <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
            {isNew ? (
              <Field label="Date" required error={err("date")} className="sm:col-span-2">
                {(p) => <Input {...p} type="date" name="date" defaultValue={val("date", defaultDate)} required disabled={isPending || locked} />}
              </Field>
            ) : (
              <Field label="This day is" className="sm:col-span-2">
                {(p) => (
                  <Select {...p} name="dayType" value={dayType} onChange={(e) => setDayType(e.target.value)} disabled={isPending || locked}>
                    <option value="working">Working</option>
                    <option value="off_day">Off (one-off)</option>
                    <option value="weekly_off">Weekly off</option>
                  </Select>
                )}
              </Field>
            )}
            {isNew ? <input type="hidden" name="dayType" value="working" /> : null}
            {working ? (
              <>
                <Field label="Branch" required error={err("branchId")} className="sm:col-span-2">
                  {(p) => (
                    <Select {...p} name="branchId" value={branchId} onChange={(e) => setBranchId(e.target.value)} required disabled={isPending || locked}>
                      <option value="">Choose a branch</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                {branchTimings.length ? (
                  <div className="flex flex-col gap-2 sm:col-span-2">
                    <span className="text-sm font-medium">Shift timing</span>
                    <div className="flex flex-wrap gap-2">
                      {branchTimings.map((t) => {
                        const active = t.start === start && t.end === end;
                        return (
                          <button
                            key={`${t.start}-${t.end}`}
                            type="button"
                            disabled={locked}
                            onClick={() => {
                              setStart(t.start);
                              setEnd(t.end);
                            }}
                            className={`rounded-full border px-3 py-1 text-xs transition disabled:opacity-50 ${active ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"}`}
                          >
                            {t.label}: {formatTime(t.start)} – {formatTime(t.end)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                <Field label="Start" required error={err("start")}>
                  {(p) => <Input {...p} type="time" name="start" value={start} onChange={(e) => setStart(e.target.value)} required disabled={isPending || locked} />}
                </Field>
                <Field label="End" required hint="Earlier than start = runs past midnight." error={err("end")}>
                  {(p) => <Input {...p} type="time" name="end" value={end} onChange={(e) => setEnd(e.target.value)} required disabled={isPending || locked} />}
                </Field>
              </>
            ) : null}
            {isNew ? (
              <Field label="Doctor" required error={err("doctorId")} className="sm:col-span-2">
                {(p) => (
                  <Select {...p} name="doctorId" defaultValue={val("doctorId", "")} required disabled={isPending || locked}>
                    <option value="">Choose a doctor</option>
                    {branchDoctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : null}
            <Field label="Note" hint="Optional. Shown on the roster." className="sm:col-span-2">
              {(p) => <Input {...p} name="note" maxLength={300} defaultValue={val("note", shift?.note)} disabled={isPending || locked} />}
            </Field>
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button asChild variant="outline" disabled={isPending}>
            <Link href={returnTo}>Cancel</Link>
          </Button>
          <Button type="submit" disabled={isPending || locked} onClick={() => confirmRef.current && (confirmRef.current.value = "")}>
            {isPending ? "Saving…" : "Save as draft"}
          </Button>
        </div>
      </form>

      {askSame && failed ? (
        <div role="dialog" aria-modal="true" aria-label="Same shift already taken" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl border bg-card p-5 shadow-lg">
            <h2 className="font-heading text-lg font-semibold">This shift already has a doctor</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{failed.error}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDismissed(state)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (confirmRef.current) confirmRef.current.value = "1";
                  setDismissed(state);
                  formRef.current?.requestSubmit();
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {shift?.id ? (
        <div className="flex flex-col items-start gap-1.5">
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            disabled={isPending || removing || locked}
            onClick={onRemove}
          >
            {removing ? "Removing…" : "Remove from roster"}
          </Button>
          {removeError ? <FormError>{removeError}</FormError> : null}
        </div>
      ) : null}
    </div>
  );
}
