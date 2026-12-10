"use client";

import Link from "next/link";
import { Printer, X } from "lucide-react";
import { useActionState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { FormState } from "@/lib/forms";
import { addLineItemAction, removeLineItemAction, saveAdjustmentsAction, saveIncentiveAction } from "@/lib/wage/actions";
import type { FeeSlip } from "@/lib/wage/data";
import type { IncentiveType } from "@/lib/wage/incentives";
import { rupees as rupeesBase } from "@/lib/wage/format";

export function PrintButton() {
  return (
    <Button type="button" variant="outline" onClick={() => window.print()}>
      <Printer />
      Print or save PDF
    </Button>
  );
}

export function Adjustments({
  slip,
  incentiveTypes,
  canManageTypes,
  currencyCode,
}: {
  slip: FeeSlip;
  incentiveTypes: IncentiveType[];
  canManageTypes: boolean;
  currencyCode: string;
}) {
  const rupees = (v: number) => rupeesBase(v, currencyCode);
  const [adj, adjAction, adjPending] = useActionState<FormState | null, FormData>(
    saveAdjustmentsAction.bind(null, slip.id),
    null,
  );
  const [item, itemAction, itemPending] = useActionState<FormState | null, FormData>(
    addLineItemAction.bind(null, slip.id),
    null,
  );
  const [removing, startRemove] = useTransition();
  const adjErr = adj && !adj.ok ? adj : null;
  const itemErr = item && !item.ok ? item : null;

  return (
    <Card data-print="hide">
      <CardHeader>
        <CardTitle as="h2">Adjustments</CardTitle>
        <CardDescription>Allowed until the month&apos;s report is generated.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-8">
        <form action={adjAction} className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          {adjErr ? <div className="sm:col-span-3"><FormError>{adjErr.error}</FormError></div> : null}
          {adj?.ok ? <p role="status" className="text-sm text-primary sm:col-span-3">{adj.message}</p> : null}
          <Field label={`Bonus (${currencyCode})`} error={adjErr?.fields?.bonus}>
            {(p) => <Input {...p} name="bonus" type="number" min={0} step="0.01" defaultValue={slip.bonus || ""} />}
          </Field>
          <Field label={`Ad hoc deduction (${currencyCode})`} hint="e.g. advance recovery" error={adjErr?.fields?.adhocDeduction}>
            {(p) => <Input {...p} name="adhocDeduction" type="number" min={0} step="0.01" defaultValue={slip.adhocDeduction || ""} />}
          </Field>
          <Button type="submit" disabled={adjPending}>
            {adjPending ? "Saving…" : "Save"}
          </Button>
        </form>

        <Incentives slip={slip} types={incentiveTypes} canManageTypes={canManageTypes} currencyCode={currencyCode} />

        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">Other fee heads</h3>
          {slip.items.length ? (
            <ul className="divide-y rounded-md border text-sm">
              {slip.items.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span>
                    {i.label}
                    <span className="ml-2 text-xs text-muted-foreground">{i.kind === "earning" ? "Earning" : "Deduction"}</span>
                  </span>
                  <span className="flex items-center gap-2 tabular-nums">
                    {i.kind === "deduction" ? "− " : ""}
                    {rupees(i.amount)}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${i.label}`}
                      disabled={removing}
                      onClick={() => startRemove(() => removeLineItemAction(i.id, slip.id))}
                    >
                      <X />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">None yet, for example a one-off procedure fee.</p>
          )}
          {item?.ok ? (
            <p role="status" className="text-sm text-primary">
              {item.message}
            </p>
          ) : null}
          <form
            action={itemAction}
            key={item?.ok ? `added-${slip.items.length}` : "form"}
            className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
          >
            {itemErr ? <div className="sm:col-span-4"><FormError>{itemErr.error}</FormError></div> : null}
            <Field label="Fee head" error={itemErr?.fields?.label}>
              {(p) => <Input {...p} name="label" maxLength={80} defaultValue={itemErr?.values?.label ?? ""} />}
            </Field>
            <Field label={`Amount (${currencyCode})`} error={itemErr?.fields?.amount}>
              {(p) => <Input {...p} name="amount" type="number" min={0} step="0.01" defaultValue={itemErr?.values?.amount ?? ""} />}
            </Field>
            <Field label="Type">
              {(p) => (
                <Select {...p} name="kind" defaultValue={itemErr?.values?.kind ?? "earning"}>
                  <option value="earning">Earning</option>
                  <option value="deduction">Deduction</option>
                </Select>
              )}
            </Field>
            <Button type="submit" variant="outline" disabled={itemPending}>
              {itemPending ? "Adding…" : "Add"}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Incentive lines for this run, picked from the types set up in Settings.
 * Picking a type that is already on the run updates its amount.
 */
function Incentives({
  slip,
  types,
  canManageTypes,
  currencyCode,
}: {
  slip: FeeSlip;
  types: IncentiveType[];
  canManageTypes: boolean;
  currencyCode: string;
}) {
  const [state, action, pending] = useActionState<FormState | null, FormData>(saveIncentiveAction.bind(null, slip.id), null);
  const [removing, startRemove] = useTransition();
  const err = state && !state.ok ? state : null;
  const rupees = (v: number) => rupeesBase(v, currencyCode);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-medium">Incentives</h3>
        <p className="text-xs text-muted-foreground">
          Added to gross before TDS, and shown on the doctor&apos;s slip as their own lines with the year to date. 0 is allowed.
        </p>
      </div>
      {slip.incentives.length ? (
        <ul className="divide-y rounded-md border text-sm">
          {slip.incentives.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span>{i.label}</span>
              <span className="flex items-center gap-2 tabular-nums">
                {rupees(i.amount)}
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${i.label}`}
                  disabled={removing}
                  onClick={() => startRemove(() => removeLineItemAction(i.id, slip.id))}
                >
                  <X />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {state?.ok ? (
        <p role="status" className="text-sm text-primary">
          {state.message}
        </p>
      ) : null}
      {types.length ? (
        <form
          action={action}
          key={state?.ok ? `saved-${slip.incentives.length}-${slip.incentivesTotal}` : "form"}
          className="grid gap-4 sm:grid-cols-[2fr_1fr_auto] sm:items-end"
        >
          {err ? (
            <div className="sm:col-span-3">
              <FormError>{err.error}</FormError>
            </div>
          ) : null}
          <Field label="Incentive" error={err?.fields?.incentiveTypeId}>
            {(p) => (
              <Select {...p} name="incentiveTypeId" defaultValue={err?.values?.incentiveTypeId ?? ""} required>
                <option value="" disabled>
                  Pick one
                </option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {slip.incentives.some((i) => i.typeId === t.id) ? " (update amount)" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={`Amount (${currencyCode})`} error={err?.fields?.amount}>
            {(p) => <Input {...p} name="amount" type="number" min={0} step="0.01" required defaultValue={err?.values?.amount ?? ""} />}
          </Field>
          <Button type="submit" variant="outline" disabled={pending}>
            {pending ? "Saving…" : "Add"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          No incentive types yet.{" "}
          {canManageTypes ? (
            <Link href="/app/settings/incentives" className="text-primary underline-offset-4 hover:underline">
              Set them up in Settings
            </Link>
          ) : (
            "Ask whoever manages the wage master to set them up in Settings."
          )}
        </p>
      )}
    </div>
  );
}
