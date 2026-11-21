"use client";

import { useActionState, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";
import { saveTemplateAction, sendTestNotificationAction } from "@/lib/notifications/actions";
import { TEMPLATE_DEFS, type TemplateKey } from "@/lib/notifications/templates";
import { saveNotificationTogglesAction } from "@/lib/settings/actions";
import type { OrgSettings } from "@/lib/settings/data";

function useForm(action: (p: FormState | null, f: FormData) => Promise<FormState>) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(action, null);
  const failed = state && !state.ok ? state : null;
  const succeeded = state && state.ok ? state : null;
  return { formAction, isPending, failed, succeeded };
}

function Toggle({ name, label, hint, defaultChecked, disabled }: { name: string; label: string; hint: string; defaultChecked: boolean; disabled: boolean }) {
  return (
    <label className="flex items-start gap-3 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} disabled={disabled} className="mt-0.5 size-4 accent-[var(--primary)]" />
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

export function NotificationTogglesForm({ s }: { s: OrgSettings }) {
  const { formAction, isPending, failed } = useForm(saveNotificationTogglesAction);
  return (
    <form action={formAction} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <h2 className="text-base font-semibold">Master switches</h2>
          <Toggle
            name="pushMasterEnabled"
            label="Manage push notifications"
            hint="Turns push off for every branch at once. A branch can still be switched off on its own even while this stays on."
            defaultChecked={s.pushMasterEnabled}
            disabled={isPending}
          />
          <Toggle
            name="emailMasterEnabled"
            label="Manage email notifications"
            hint="Turns off the schedule, leave, swap and open-shift emails sent to doctors. Other mail (sign-in, invoices) is unaffected."
            defaultChecked={s.emailMasterEnabled}
            disabled={isPending}
          />
          <Field
            label="Default pay-type note"
            required
            error={undefined}
            hint="Used as the {{pay_type}} placeholder in the open-shift WhatsApp message, e.g. 'Immediately after shift ends.'"
          >
            {(p) => <Input {...p} name="defaultPayTypeNote" defaultValue={s.defaultPayTypeNote} disabled={isPending} maxLength={200} />}
          </Field>
        </CardContent>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

function TemplateCard({ def, current }: { def: (typeof TEMPLATE_DEFS)[number]; current: string }) {
  const { formAction, isPending, failed, succeeded } = useForm(saveTemplateAction);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-6">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-medium">{def.label}</h3>
          <span className="text-xs text-muted-foreground">{def.channel === "push" ? "Push" : "WhatsApp"}</span>
        </div>
        {failed ? <FormError>{failed.error}</FormError> : null}
        {succeeded?.ok ? (
          <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-xs text-primary">
            Saved.
          </p>
        ) : null}
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="key" value={def.key} />
          <Textarea
            ref={textareaRef}
            name="body"
            defaultValue={current}
            disabled={isPending}
            rows={def.channel === "whatsapp" ? 8 : 3}
            maxLength={1000}
            className="font-mono text-xs"
          />
          <p className="text-xs text-muted-foreground">
            Placeholders: {def.placeholders.map((p) => `{{${p}}}`).join(", ")}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isPending}
              onClick={() => {
                if (textareaRef.current) textareaRef.current.value = def.default;
              }}
            >
              Reset to default
            </Button>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function TemplatesSection({ overrides }: { overrides: Map<TemplateKey, string> }) {
  const push = TEMPLATE_DEFS.filter((t) => t.channel === "push");
  const whatsapp = TEMPLATE_DEFS.filter((t) => t.channel === "whatsapp");
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="mb-3 text-base font-semibold">Push notification templates</h2>
        <div className="flex flex-col gap-4">
          {push.map((def) => (
            <TemplateCard key={def.key} def={def} current={overrides.get(def.key) ?? def.default} />
          ))}
        </div>
      </div>
      <div>
        <h2 className="mb-3 text-base font-semibold">WhatsApp templates</h2>
        <div className="flex flex-col gap-4">
          {whatsapp.map((def) => (
            <TemplateCard key={def.key} def={def} current={overrides.get(def.key) ?? def.default} />
          ))}
        </div>
      </div>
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
          <p className="text-sm text-muted-foreground">Sends the message below to one doctor right now, by push and by email, bypassing the templates above.</p>
        </div>
        {failed ? <FormError>{failed.error}</FormError> : null}
        {succeeded?.ok ? (
          <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
            {succeeded.message}
          </p>
        ) : null}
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
