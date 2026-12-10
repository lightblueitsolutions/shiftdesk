"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";
import {
  resetNotificationRuleAction,
  saveNotificationRuleAction,
  sendTestNotificationAction,
} from "@/lib/notifications/actions";
import { COMMON_PLACEHOLDERS, EVENT_DEFS, EVENT_GROUPS, FIXED_AUDIENCES, type EventDef } from "@/lib/notifications/events";
import type { NotificationRuleRow } from "@/lib/notifications/templates-data";
import { saveNotificationTogglesAction } from "@/lib/settings/actions";
import type { OrgSettings } from "@/lib/settings/data";
import { cn } from "@/lib/utils";

function useForm(action: (p: FormState | null, f: FormData) => Promise<FormState>) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(action, null);
  const failed = state && !state.ok ? state : null;
  const succeeded = state && state.ok ? state : null;
  return { formAction, isPending, failed, succeeded };
}

function Toggle({ name, label, hint, defaultChecked, disabled }: { name: string; label: string; hint?: string; defaultChecked: boolean; disabled: boolean }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} disabled={disabled} className="mt-0.5 size-4 accent-[var(--primary)]" />
      <span>
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

function Saved({ text }: { text?: string }) {
  return (
    <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
      {text ?? "Saved."}
    </p>
  );
}

function Placeholders({ names }: { names: string[] }) {
  return (
    <p className="text-xs text-muted-foreground">
      Placeholders: <span className="font-mono">{names.map((p) => `{{${p}}}`).join("  ")}</span>
    </p>
  );
}

export function NotificationTogglesForm({ s }: { s: OrgSettings }) {
  const { formAction, isPending, failed, succeeded } = useForm(saveNotificationTogglesAction);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {failed ? <FormError>{failed.error}</FormError> : null}
      {succeeded ? <Saved /> : null}
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <div>
            <h2 className="text-base font-semibold">Master switches</h2>
            <p className="text-sm text-muted-foreground">Off here means off for every action below, whatever its own setting says.</p>
          </div>
          <Toggle
            name="pushMasterEnabled"
            label="Manage push notifications"
            hint="Send push notifications at all. Each branch can still switch push off for itself in Branch Master."
            defaultChecked={s.pushMasterEnabled}
            disabled={isPending}
          />
          <Toggle
            name="emailMasterEnabled"
            label="Manage email notifications"
            hint="Send workflow emails at all. Sign-in and password emails are not affected."
            defaultChecked={s.emailMasterEnabled}
            disabled={isPending}
          />
          <Field
            label="Default pay-type note"
            required
            error={failed?.fields?.defaultPayTypeNote}
            hint="Fills {{pay_type}} in the open-shift WhatsApp message, e.g. 'Immediately after shift ends.'"
          >
            {(p) => <Input {...p} name="defaultPayTypeNote" defaultValue={s.defaultPayTypeNote} disabled={isPending} maxLength={200} />}
          </Field>
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Save switches"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}

function Chip({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium",
        on ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground line-through",
      )}
    >
      {children}
    </span>
  );
}

function RuleCard({ def, rule, roles }: { def: EventDef; rule: NotificationRuleRow | undefined; roles: { id: string; name: string }[] }) {
  const { formAction, isPending, failed, succeeded } = useForm(saveNotificationRuleAction);
  const push = rule?.pushEnabled ?? true;
  const email = rule?.emailEnabled ?? true;
  const audiences = new Set(rule?.audiences ?? def.audiences);
  const options = [...FIXED_AUDIENCES.map((a) => ({ code: a.code, label: a.label, hint: a.hint })), ...roles.map((r) => ({ code: `role:${r.id}`, label: r.name, hint: "Everyone with this role at the branch" }))];
  const recipientNames = options.filter((o) => audiences.has(o.code)).map((o) => o.label);
  const err = (n: string) => failed?.fields?.[n];

  return (
    <details className="group rounded-lg border bg-card">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <span className="font-medium">{def.label}</span>
        {rule ? <span className="text-xs text-muted-foreground">customised</span> : null}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          <Chip on={push}>Push</Chip>
          <Chip on={email}>Email</Chip>
          <span className="text-xs text-muted-foreground">→ {recipientNames.length ? recipientNames.join(", ") : "nobody"}</span>
        </span>
      </summary>
      <form action={formAction} className="flex flex-col gap-5 border-t px-4 py-4" key={JSON.stringify(rule ?? null)}>
        <input type="hidden" name="event" value={def.key} />
        <p className="text-sm text-muted-foreground">{def.when}</p>
        {failed ? <FormError>{failed.error}</FormError> : null}
        {succeeded ? <Saved text={succeeded.message} /> : null}

        <div className="flex flex-wrap gap-6">
          <Toggle name="pushEnabled" label="Send push notification" defaultChecked={push} disabled={isPending} />
          <Toggle name="emailEnabled" label="Send email" defaultChecked={email} disabled={isPending} />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Who receives it</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((o) => (
              <label key={o.code} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  name="audience"
                  value={o.code}
                  defaultChecked={audiences.has(o.code)}
                  disabled={isPending}
                  className="mt-0.5 size-4 accent-[var(--primary)]"
                />
                <span>
                  {o.label}
                  <span className="block text-xs text-muted-foreground">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <h4 className="text-sm font-semibold">Push notification</h4>
            <Field label="Title" error={err("pushTitle")}>
              {(p) => <Input {...p} name="pushTitle" defaultValue={rule?.pushTitle ?? def.push.title} maxLength={120} disabled={isPending} />}
            </Field>
            <Field label="Message" error={err("pushBody")}>
              {(p) => <Textarea {...p} name="pushBody" rows={3} defaultValue={rule?.pushBody ?? def.push.body} maxLength={500} disabled={isPending} />}
            </Field>
          </div>
          <div className="flex flex-col gap-2 rounded-md border border-dashed p-3 text-sm">
            <h4 className="font-semibold">Email</h4>
            <p className="text-muted-foreground">
              The email&apos;s subject and wording are edited in{" "}
              <Link href="/app/settings/templates?channel=email" className="font-medium text-primary underline-offset-4 hover:underline">
                Message Templates
              </Link>
              , alongside the SMS and WhatsApp versions of this message.
            </p>
          </div>
        </div>
        <Placeholders names={[...COMMON_PLACEHOLDERS, ...def.placeholders]} />

        <div className="flex justify-end gap-2">
          {rule ? (
            <Button type="submit" variant="ghost" formAction={resetNotificationRuleAction.bind(null, def.key)} disabled={isPending}>
              Reset to default
            </Button>
          ) : null}
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </details>
  );
}

export function NotificationRules({ rules, roles }: { rules: Record<string, NotificationRuleRow>; roles: { id: string; name: string }[] }) {
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold">When to notify, whom, and what it says</h2>
        <p className="text-sm text-muted-foreground">
          Each action below can send a push notification, an email, both or neither. Open one to choose who receives it and edit the title and wording.
        </p>
      </div>
      {EVENT_GROUPS.map((group) => (
        <div key={group} className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-muted-foreground">{group}</h3>
          {EVENT_DEFS.filter((d) => d.group === group).map((def) => (
            <RuleCard key={def.key} def={def} rule={rules[def.key]} roles={roles} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function TestNotificationForm({ doctors }: { doctors: { id: string; fullName: string }[] }) {
  const { formAction, isPending, failed, succeeded } = useForm(sendTestNotificationAction);
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        <div>
          <h2 className="text-base font-semibold">Send a test notification</h2>
          <p className="text-sm text-muted-foreground">Sends the message below to one doctor right now, by push and by email.</p>
        </div>
        {failed ? <FormError>{failed.error}</FormError> : null}
        {succeeded ? <Saved text={succeeded.message} /> : null}
        <form action={formAction} className="flex flex-col gap-4">
          <Field label="Doctor" required error={failed?.fields?.doctorId}>
            {(p) => (
              <Select {...p} name="doctorId" defaultValue="" disabled={isPending}>
                <option value="" disabled>
                  Choose a doctor
                </option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Message" required error={failed?.fields?.message}>
            {(p) => <Textarea {...p} name="message" rows={3} maxLength={500} disabled={isPending} placeholder="Type exactly what the doctor should see…" />}
          </Field>
          <div className="flex justify-end">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Sending…" : "Send test now"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
