"use client";

import { Archive, ArchiveRestore, Pencil, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountdownConfirm } from "@/components/ui/countdown-confirm";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Badge, EmptyState } from "@/components/ui/page-header";
import type { FormState } from "@/lib/forms";
import {
  createIncentiveTypeAction,
  deleteIncentiveTypeAction,
  renameIncentiveTypeAction,
  setIncentiveTypeActiveAction,
} from "@/lib/wage/incentive-actions";
import type { IncentiveType } from "@/lib/wage/incentives";

export function AddIncentiveType() {
  const [state, action, pending] = useActionState<FormState | null, FormData>(createIncentiveTypeAction, null);
  const err = state && !state.ok ? state : null;
  return (
    <Card>
      <CardContent className="pt-6">
        <form action={action} className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          {err ? (
            <div className="sm:col-span-2">
              <FormError>{err.error}</FormError>
            </div>
          ) : null}
          {state?.ok ? (
            <p role="status" className="text-sm text-primary sm:col-span-2">
              {state.message}
            </p>
          ) : null}
          <Field label="New incentive type" hint="e.g. Home Visit Fee, On-call Bonus" error={err?.fields?.name}>
            {(p) => <Input {...p} name="name" maxLength={60} required defaultValue={err?.values?.name ?? ""} />}
          </Field>
          <Button type="submit" disabled={pending}>
            {pending ? "Adding…" : "Add"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function IncentiveTypeList({ types }: { types: IncentiveType[] }) {
  if (!types.length) {
    return <EmptyState title="No incentive types yet" description="Add one above. It then appears in the picklist when payroll is finalised." />;
  }
  return (
    <ul className="divide-y rounded-lg border bg-card text-sm">
      {types.map((t) => (
        <Row key={t.id} type={t} />
      ))}
    </ul>
  );
}

function Row({ type }: { type: IncentiveType }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<FormState | null, FormData>(renameIncentiveTypeAction.bind(null, type.id), null);
  const [toggling, startToggle] = useTransition();
  const [toggleError, setToggleError] = useState<string | null>(null);
  const err = state && !state.ok ? state : null;

  if (editing && !state?.ok) {
    return (
      <li className="px-4 py-3">
        <form action={action} className="flex flex-wrap items-center gap-2">
          <Input name="name" maxLength={60} required defaultValue={err?.values?.name ?? type.name} className="max-w-xs" aria-label="Incentive name" autoFocus />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          {err ? <p className="basis-full text-sm text-destructive">{err.error}</p> : null}
        </form>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <span className="flex items-center gap-2">
        <span className={type.isActive ? "font-medium" : "font-medium text-muted-foreground"}>{type.name}</span>
        {type.isActive ? null : <Badge tone="neutral">Archived</Badge>}
        {state?.ok ? <span className="text-xs text-primary">{state.message}</span> : null}
        {toggleError ? <span className="text-xs text-destructive">{toggleError}</span> : null}
      </span>
      <span className="flex items-center gap-1">
        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
          <Pencil />
          Rename
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={toggling}
          onClick={() =>
            startToggle(async () => {
              const r = await setIncentiveTypeActiveAction(type.id, !type.isActive);
              setToggleError(r.ok ? null : (r.error ?? "Could not save."));
            })
          }
        >
          {type.isActive ? <Archive /> : <ArchiveRestore />}
          {type.isActive ? "Archive" : "Restore"}
        </Button>
        {type.inUse ? null : (
          <CountdownConfirm
            label={
              <>
                <Trash2 />
                Delete
              </>
            }
            variant="outline"
            seconds={5}
            title={`Delete ${type.name}?`}
            body="It has never been paid on a payroll run, so nothing else changes."
            confirmLabel="Delete"
            action={() => deleteIncentiveTypeAction(type.id)}
          />
        )}
      </span>
    </li>
  );
}
