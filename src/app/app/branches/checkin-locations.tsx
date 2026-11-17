"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CheckinLocation } from "@/lib/branches/checkin-locations";
import {
  addCheckinLocationAction,
  deleteCheckinLocationAction,
  toggleCheckinLocationAction,
} from "@/lib/branches/checkin-location-actions";
import type { FormState } from "@/lib/forms";

/**
 * Where a doctor's self check-in is allowed to succeed for this branch.
 *
 * Without at least one active row here, self check-in has nothing to measure
 * distance against and refuses every attempt — see
 * `lib/timesheets/clock-actions.ts`.
 */
export function CheckinLocations({ branchId, locations }: { branchId: string; locations: CheckinLocation[] }) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(
    addCheckinLocationAction.bind(null, branchId),
    null,
  );
  const [busy, startBusy] = useTransition();
  const failed = state && !state.ok ? state : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2">Check-in locations</CardTitle>
        <CardDescription>
          Where a doctor&apos;s phone must be for self check-in to work at this branch. Counter check-in is not affected.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {locations.length ? (
          <ul className="divide-y rounded-md border text-sm">
            {locations.map((loc) => (
              <li key={loc.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                <div>
                  <span className="font-medium">{loc.label}</span>
                  {!loc.isActive ? <span className="ml-2 text-xs text-muted-foreground">(inactive)</span> : null}
                  <div className="text-xs text-muted-foreground">
                    {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)} · {loc.radiusMetres} m radius
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => startBusy(() => toggleCheckinLocationAction(branchId, loc.id, !loc.isActive))}
                  >
                    {loc.isActive ? "Deactivate" : "Activate"}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label={`Remove ${loc.label}`}
                    disabled={busy}
                    onClick={() => startBusy(() => deleteCheckinLocationAction(branchId, loc.id))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            None yet. Self check-in will refuse every attempt at this branch until one is added.
          </p>
        )}

        <form
          action={formAction}
          key={state?.ok ? `added-${locations.length}` : "form"}
          className="grid gap-4 sm:grid-cols-[1fr_1.4fr_7rem_auto] sm:items-end"
        >
          {failed ? <div className="sm:col-span-4"><FormError>{failed.error}</FormError></div> : null}
          <Field label="Name" hint="e.g. Reception" error={failed?.fields?.label}>
            {(p) => <Input {...p} name="label" maxLength={60} defaultValue={failed?.values?.label ?? ""} disabled={isPending} />}
          </Field>
          <Field
            label="Location"
            hint="Paste a Google Maps link, or type latitude, longitude"
            error={failed?.fields?.coordinates}
          >
            {(p) => (
              <Input
                {...p}
                name="coordinates"
                placeholder="https://maps.google.com/..."
                defaultValue={failed?.values?.coordinates ?? ""}
                disabled={isPending}
              />
            )}
          </Field>
          <Field label="Radius (m)" error={failed?.fields?.radiusMetres}>
            {(p) => (
              <Input
                {...p}
                name="radiusMetres"
                type="number"
                min={10}
                max={2000}
                defaultValue={failed?.values?.radiusMetres ?? "50"}
                disabled={isPending}
              />
            )}
          </Field>
          <Button type="submit" variant="outline" disabled={isPending}>
            {isPending ? "Adding…" : "Add"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
