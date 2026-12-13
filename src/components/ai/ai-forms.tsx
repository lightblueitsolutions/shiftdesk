"use client";

import { useActionState, useId, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  disconnectAiAction,
  disconnectAllAiAction,
  setAiAssistantAccessAction,
  setMyAiAccessAction,
  setRoleAiAssistantAction,
} from "@/lib/ai/actions";
import type { FormState } from "@/lib/forms";
import { cn } from "@/lib/utils";

const ACTIONS = { tenant: setAiAssistantAccessAction, my: setMyAiAccessAction, role: setRoleAiAssistantAction } as const;

function Status({ state }: { state: FormState | null }) {
  if (!state) return null;
  return state.ok ? (
    <p role="status" className="text-xs text-muted-foreground">
      {state.message ?? "Saved."}
    </p>
  ) : (
    <p role="alert" className="text-xs font-medium text-destructive">
      {state.error}
    </p>
  );
}

/** The switch look ShiftDesk uses elsewhere (Template Master), as a real checkbox for the form. */
export function SwitchControl({
  id,
  name,
  checked,
  disabled,
  onChange,
  describedBy,
}: {
  id: string;
  name?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  describedBy?: string;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <input
        id={id}
        name={name}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.currentTarget.checked)}
        className="peer absolute inset-0 z-10 size-full cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-not-allowed"
      />
      <span
        aria-hidden
        className={cn(
          "inline-flex h-6 w-11 items-center rounded-full transition-colors peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 peer-disabled:opacity-50",
          checked ? "bg-primary" : "bg-[var(--line)]",
        )}
      >
        <span className={cn("inline-block size-5 rounded-full bg-white shadow-sm transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </span>
    </span>
  );
}

/**
 * One AI switch that saves as soon as it is flipped: the organisation switch (§22.4), a role's
 * setting (§22.5) or My AI access (§22.6). Switching Off ends the matching connections at once.
 */
export function AiSwitch({
  kind,
  checked,
  label,
  help,
  disabled,
  roleId,
}: {
  kind: keyof typeof ACTIONS;
  checked: boolean;
  label: string;
  help?: string;
  disabled?: boolean;
  roleId?: string;
}) {
  const [value, setValue] = useState(checked);
  const [state, action, pending] = useActionState<FormState | null, FormData>(async (prev, formData) => {
    const result = await ACTIONS[kind](prev, formData);
    // A refused save puts the switch back where the database still has it.
    if (!result.ok) setValue(formData.get("on") !== "on");
    return result;
  }, null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  return (
    <form ref={form} action={action} className="flex flex-col gap-1.5">
      {roleId ? <input type="hidden" name="role_id" value={roleId} /> : null}
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id} className="min-w-0">
          <span className="block text-sm font-medium">{label}</span>
          {help ? (
            <span id={`${id}-help`} className="block text-sm text-muted-foreground">
              {help}
            </span>
          ) : null}
        </label>
        <div className="flex items-center gap-2">
          {pending ? <Loader2 aria-hidden className="size-4 animate-spin text-muted-foreground" /> : null}
          <span className="micro w-6 text-right text-muted-foreground" aria-hidden>
            {value ? "On" : "Off"}
          </span>
          <SwitchControl
            id={id}
            name="on"
            checked={value}
            disabled={disabled || pending}
            describedBy={help ? `${id}-help` : undefined}
            onChange={(next) => {
              setValue(next);
              // Submit after React has rendered the new checked state into the form.
              queueMicrotask(() => form.current?.requestSubmit());
            }}
          />
        </div>
      </div>
      <Status state={state} />
    </form>
  );
}

/** Disconnect one connection. */
export function DisconnectButton({ id, label = "Disconnect" }: { id: string; label?: string }) {
  const [state, action, pending] = useActionState<FormState | null, FormData>(disconnectAiAction, null);
  return (
    <form action={action} className="inline-flex flex-col items-start gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        {label}
      </Button>
      {state && !state.ok ? <Status state={state} /> : null}
    </form>
  );
}

/** Disconnect all: the user's own, or (scope "all") everyone's in the organisation. Asks once. */
export function DisconnectAllButton({ scope, question }: { scope: "mine" | "all"; question: string }) {
  const [state, action, pending] = useActionState<FormState | null, FormData>(disconnectAllAiAction, null);
  const [asking, setAsking] = useState(false);
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="scope" value={scope} />
      {asking && !pending ? (
        <div role="alertdialog" className="flex flex-wrap items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm">
          <span>{question}</span>
          <Button type="submit" size="sm">
            Disconnect all
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setAsking(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setAsking(true)}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Disconnect all
        </Button>
      )}
      {state && !state.ok ? <Status state={state} /> : null}
    </form>
  );
}
