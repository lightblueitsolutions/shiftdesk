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
import { applyLeaveAction } from "@/lib/leave/actions";
import type { LeaveDoctor, LeaveType } from "@/lib/leave/data";

export function LeaveForm({
  doctors,
  types,
  today,
  doctorId,
}: {
  doctors: LeaveDoctor[];
  types: LeaveType[];
  today: string;
  doctorId: string;
}) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(applyLeaveAction, null);
  const failed = state && !state.ok ? state : null;
  const v = failed?.values ?? {};
  const err = (n: string) => failed?.fields?.[n];
  const [doctor, setDoctor] = useState(v.doctorId ?? doctorId);
  const [type, setType] = useState(v.type ?? types[0]?.code ?? "");
  const [multiDay, setMultiDay] = useState(Boolean(v.to && v.to !== v.from));
  const chosen = doctors.find((d) => d.id === doctor);
  const t = types.find((x) => x.code === type);

  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <Field label="Doctor" required error={err("doctorId")} className="sm:col-span-2">
            {(p) => (
              <Select {...p} name="doctorId" defaultValue={doctor} onChange={(e) => setDoctor(e.target.value)} disabled={isPending}>
                <option value="">Choose a doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Leave type"
            required
            error={err("type")}
            hint={t?.description ?? undefined}
            className="sm:col-span-2"
          >
            {(p) => (
              <Select {...p} name="type" defaultValue={type} onChange={(e) => setType(e.target.value)} disabled={isPending}>
                {types.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="First day" required error={err("from")}>
            {(p) => <Input {...p} type="date" name="from" defaultValue={v.from ?? today} disabled={isPending} />}
          </Field>
          <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2">
            <input
              type="checkbox"
              checked={multiDay}
              onChange={(e) => setMultiDay(e.target.checked)}
              disabled={isPending}
              className="size-4 accent-primary"
            />
            Apply for more than 1 day?
          </label>
          {multiDay ? (
            <Field label="Last day" error={err("to")}>
              {(p) => <Input {...p} type="date" name="to" defaultValue={v.to ?? ""} disabled={isPending} />}
            </Field>
          ) : null}
          <Field label="Reason" error={err("reason")} className="sm:col-span-2">
            {(p) => <Textarea {...p} name="reason" rows={3} maxLength={500} defaultValue={v.reason ?? ""} disabled={isPending} />}
          </Field>
          {chosen && t?.hasQuota ? (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              {chosen.name}&apos;s {t.name} quota is {chosen.quota} day{chosen.quota === 1 ? "" : "s"} a month. A request past it is
              still filed, flagged as over quota, and always needs an approver&apos;s decision.
            </p>
          ) : null}
          {chosen?.autoApprove ? (
            <p className="text-sm text-muted-foreground sm:col-span-2">This doctor&apos;s leave is approved automatically when within quota.</p>
          ) : null}
        </CardContent>
      </Card>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" disabled={isPending}>
          <Link href="/app/leave">Cancel</Link>
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Filing…" : "File request"}
        </Button>
      </div>
    </form>
  );
}
