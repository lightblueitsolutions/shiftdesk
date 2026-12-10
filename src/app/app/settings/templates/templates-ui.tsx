"use client";

import { useActionState, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";
import { saveChannelTemplateAction, sendPreviewEmailAction, setChannelMasterAction } from "@/lib/templates/actions";
import { type ChannelDef, PLACEHOLDER_LABELS, renderSample, unknownPlaceholders } from "@/lib/templates/catalogue";
import type { TemplateRow } from "@/lib/templates/data";

function Status({ state }: { state: FormState | null }) {
  if (!state) return null;
  return state.ok ? (
    <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
      {state.message ?? "Saved."}
    </p>
  ) : (
    <FormError>{state.error}</FormError>
  );
}

export function ChannelMasterSwitch({
  channel,
  label,
  enabled,
  providerConnected,
  canEdit,
}: {
  channel: "sms" | "whatsapp_api";
  label: string;
  enabled: boolean;
  providerConnected: boolean;
  canEdit: boolean;
}) {
  const [on, setOn] = useState(enabled);
  const [state, setState] = useState<FormState | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{label} channel</h2>
            <p className="text-sm text-muted-foreground">
              Off here means no {label} message is sent for any event, whatever each template below says.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={on}
              disabled={!canEdit || isPending}
              onChange={(e) => {
                const next = e.target.checked;
                setOn(next);
                startTransition(async () => {
                  const result = await setChannelMasterAction(channel, next);
                  setState(result);
                  if (!result.ok) setOn(!next);
                });
              }}
              className="size-4 accent-[var(--primary)]"
            />
            {on ? "On" : "Off"}
          </label>
        </div>
        {providerConnected ? (
          <Badge tone="positive">Provider connected</Badge>
        ) : (
          <p className="rounded-md bg-[var(--amber-bg)] px-3 py-2 text-sm text-[var(--amber)]">
            No {label} provider is connected yet, so nothing is delivered on this channel even when it is on. The templates are saved and
            ready; they start sending once a provider is connected.
          </p>
        )}
        <Status state={state} />
      </CardContent>
    </Card>
  );
}

/** SMS segments: 160 characters for plain text, 70 once any non-GSM character (₹, Malayalam, emoji) is used. */
function smsSegments(text: string): { segments: number; unicode: boolean } {
  const unicode = /[^\x00-\x7F]/.test(text);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  const n = text.length <= single ? 1 : Math.ceil(text.length / multi);
  return { segments: n, unicode };
}

function Preview({ channel, subject, body, entityName }: { channel: ChannelDef; subject: string; body: string; entityName: string }) {
  const renderedBody = renderSample(body, entityName);
  if (channel.value === "email") {
    return (
      <div className="overflow-hidden rounded-lg border bg-card text-sm">
        <div className="bg-[var(--navy)] px-4 py-2 font-semibold text-white">ShiftDesk</div>
        <div className="flex flex-col gap-2 px-4 py-3">
          <div className="font-semibold">{renderSample(subject, entityName)}</div>
          <div className="whitespace-pre-wrap text-muted-foreground">{renderedBody}</div>
          <span className="mt-1 inline-block w-fit rounded-md bg-[var(--navy)] px-3 py-1.5 text-xs font-medium text-white">Open in ShiftDesk</span>
        </div>
      </div>
    );
  }
  if (channel.value === "sms") {
    const { segments, unicode } = smsSegments(renderedBody);
    return (
      <div className="flex flex-col gap-1">
        <div className="max-w-sm whitespace-pre-wrap rounded-2xl rounded-bl-sm bg-muted px-3 py-2 text-sm">{renderedBody}</div>
        <p className="text-xs text-muted-foreground">
          <span className="font-mono">{renderedBody.length}</span> characters · <span className="font-mono">{segments}</span> SMS
          {segments > 1 ? " segments" : " segment"}
          {unicode ? " (₹ or non-English text makes each segment 70 characters)" : ""}
        </p>
      </div>
    );
  }
  return <div className="max-w-sm whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-[var(--green-bg)] px-3 py-2 text-sm">{renderedBody}</div>;
}

export function TemplateEditor({ channel, row, canEdit, entityName }: { channel: ChannelDef; row: TemplateRow; canEdit: boolean; entityName: string }) {
  const { def } = row;
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(saveChannelTemplateAction, null);
  const [previewState, previewAction, previewPending] = useActionState<FormState | null, FormData>(sendPreviewEmailAction, null);
  const [subject, setSubject] = useState(row.subject ?? "");
  const [body, setBody] = useState(row.body);
  const [enabled, setEnabled] = useState(row.enabled);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastFocused = useRef<"subject" | "body">("body");
  const failed = state && !state.ok ? state : null;
  const readOnly = !canEdit || isPending;
  const unknown = unknownPlaceholders(`${subject} ${body}`, def.placeholders);

  const insert = (name: string) => {
    const token = `{{${name}}}`;
    const target = lastFocused.current === "subject" && channel.hasSubject ? subjectRef.current : bodyRef.current;
    const value = target === subjectRef.current ? subject : body;
    const set = target === subjectRef.current ? setSubject : setBody;
    const start = target?.selectionStart ?? value.length;
    const end = target?.selectionEnd ?? value.length;
    set(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <details className="group rounded-lg border bg-card">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
        <span className="font-medium">{def.label}</span>
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {row.customised ? <Badge>Edited</Badge> : null}
          {channel.perTemplateSwitch ? <Badge tone={row.enabled ? "positive" : "neutral"}>{row.enabled ? "On" : "Off"}</Badge> : <Badge tone="positive">Always on</Badge>}
        </span>
        <span className="w-full text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Sent when:</span> {def.trigger} <span className="font-medium text-foreground">To:</span> {def.recipients}.
        </span>
      </summary>

      <form action={formAction} className="flex flex-col gap-4 border-t px-4 py-4">
        <input type="hidden" name="channel" value={channel.value} />
        <input type="hidden" name="key" value={def.key} />
        <Status state={state} />

        {channel.perTemplateSwitch ? (
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              name="enabled"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              disabled={readOnly}
              className="mt-0.5 size-4 accent-[var(--primary)]"
            />
            <span>
              <span className="font-medium">Send this {channel.label} message</span>
              <span className="block text-muted-foreground">Off means this event sends no {channel.label}. Other channels are not affected.</span>
            </span>
          </label>
        ) : null}

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <Field label="Insert a placeholder" hint="Goes in at the cursor, in the subject or message, whichever you were last typing in.">
              {(p) => (
                <Select
                  {...p}
                  value=""
                  disabled={readOnly}
                  onChange={(e) => {
                    if (e.target.value) insert(e.target.value);
                  }}
                >
                  <option value="">Choose a placeholder…</option>
                  {def.placeholders.map((name) => (
                    <option key={name} value={name}>
                      {PLACEHOLDER_LABELS[name] ?? name} — {`{{${name}}}`}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            {channel.hasSubject ? (
              <Field label="Subject" required error={failed?.fields?.subject}>
                {(p) => (
                  <Input
                    {...p}
                    ref={subjectRef}
                    name="subject"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    onFocus={() => (lastFocused.current = "subject")}
                    maxLength={200}
                    disabled={readOnly}
                  />
                )}
              </Field>
            ) : null}
            <Field label="Message" required error={failed?.fields?.body} hint={channel.value === "email" ? "A button linking to the request is added under it." : undefined}>
              {(p) => (
                <Textarea
                  {...p}
                  ref={bodyRef}
                  name="body"
                  rows={channel.value === "sms" ? 4 : 8}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onFocus={() => (lastFocused.current = "body")}
                  maxLength={channel.maxBody}
                  disabled={readOnly}
                  className="font-mono text-xs"
                />
              )}
            </Field>
            {unknown.length ? (
              <p className="text-xs text-[var(--red)]">
                Not available here, would be sent as typed: <span className="font-mono">{unknown.map((u) => `{{${u}}}`).join(" ")}</span>
              </p>
            ) : null}
            {channel.hasProviderId ? (
              <Field
                label={channel.value === "sms" ? "DLT template ID" : "Approved template name"}
                error={failed?.fields?.providerTemplateId}
                hint={
                  channel.value === "sms"
                    ? "Indian SMS must match a template registered on DLT. Paste its ID here once registered."
                    : "WhatsApp only delivers templates Meta has approved. Paste the approved name here."
                }
              >
                {(p) => <Input {...p} name="providerTemplateId" defaultValue={row.providerTemplateId ?? ""} maxLength={120} disabled={readOnly} />}
              </Field>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-semibold">Preview</h4>
            <p className="text-xs text-muted-foreground">With sample values, for Dr. Anjali Menon.</p>
            <Preview channel={channel} subject={subject} body={body} entityName={entityName} />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {channel.value === "email" ? (
            <Button type="submit" variant="outline" formAction={previewAction} disabled={previewPending}>
              {previewPending ? "Sending…" : "Email me a preview"}
            </Button>
          ) : null}
          {canEdit ? (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={readOnly}
                onClick={() => {
                  setBody(def.body);
                  setSubject(def.subject ?? "");
                }}
              >
                Reset to default
              </Button>
              <Button type="submit" disabled={readOnly}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </>
          ) : null}
        </div>
        {previewState ? <Status state={previewState} /> : null}
      </form>
    </details>
  );
}
