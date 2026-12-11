"use client";

import { ChevronDown, Mail, MessageCircle, MessageSquareText, RotateCcw, Send, Smartphone, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/forms";
import { saveChannelTemplateAction, sendPreviewEmailAction, setChannelMasterAction } from "@/lib/templates/actions";
import { type Channel, type ChannelDef, CHANNELS, PLACEHOLDER_LABELS, renderSample, unknownPlaceholders } from "@/lib/templates/catalogue";
import type { TemplateRow } from "@/lib/templates/data";
import { cn } from "@/lib/utils";

const ICONS: Record<Channel, LucideIcon> = {
  email: Mail,
  whatsapp: MessageCircle,
  whatsapp_api: MessageSquareText,
  sms: Smartphone,
};

export type TabStatus = { tone: "positive" | "warning" | "neutral"; text: string };

const DOT: Record<TabStatus["tone"], string> = {
  positive: "bg-[var(--green)]",
  warning: "bg-[var(--amber)]",
  neutral: "bg-[var(--line)]",
};

/** The four channels as large tabs, each with the state it is in, so the whole picture reads at a glance. */
export function ChannelTabs({ active, statuses }: { active: Channel; statuses: Record<string, TabStatus> }) {
  return (
    <nav aria-label="Channels" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {CHANNELS.map((c) => {
        const Icon = ICONS[c.value];
        const on = c.value === active;
        const status = statuses[c.value];
        return (
          <Link
            key={c.value}
            href={`/app/settings/templates?channel=${c.value}`}
            aria-current={on ? "page" : undefined}
            className={cn(
              "flex items-start gap-3 rounded-xl border bg-card px-3 py-3 transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              on ? "border-[var(--navy)] bg-primary/5 ring-1 ring-[var(--navy)]" : "hover:bg-muted",
            )}
          >
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                on ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary",
              )}
            >
              <Icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className={cn("block font-heading text-sm font-semibold", on ? "text-primary" : "text-foreground")}>{c.label}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[status.tone])} />
                <span className="truncate">{status.text}</span>
              </span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function Status({ state }: { state: FormState | null }) {
  if (!state) return null;
  return state.ok ? (
    <p role="status" className="rounded-md bg-[var(--green-bg)] px-3 py-2 text-sm text-[var(--success-ink)]">
      {state.message ?? "Saved."}
    </p>
  ) : (
    <FormError>{state.error}</FormError>
  );
}

/** A real switch (role="switch"): navy track when on. A hidden input carries it in a form when `name` is set. */
function Switch({
  checked,
  onChange,
  disabled,
  label,
  name,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
  name?: string;
}) {
  return (
    <>
      {name && checked ? <input type="hidden" name={name} value="on" /> : null}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-primary" : "bg-[var(--line)]",
        )}
      >
        <span className={cn("inline-block size-5 rounded-full bg-white shadow-sm transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </button>
    </>
  );
}

export function ChannelIntro({
  channel,
  masterEnabled,
  providerConnected,
  canEdit,
  total,
  switchedOff,
  edited,
}: {
  channel: ChannelDef;
  masterEnabled: boolean | null;
  providerConnected: boolean | null;
  canEdit: boolean;
  total: number;
  switchedOff: number;
  edited: number;
}) {
  const [on, setOn] = useState((masterEnabled ?? false) && providerConnected !== false);
  const [state, setState] = useState<FormState | null>(null);
  const [isPending, startTransition] = useTransition();
  const Icon = ICONS[channel.value];
  const paid = channel.value === "sms" || channel.value === "whatsapp_api";

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start gap-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="font-heading text-base font-semibold">{channel.label} templates</h2>
          <p className="text-sm text-muted-foreground">{channel.blurb}</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              <span className="font-mono text-foreground">{total}</span> templates
            </span>
            <span>
              <span className="font-mono text-foreground">{edited}</span> edited by you
            </span>
            {channel.perTemplateSwitch ? (
              <span>
                <span className="font-mono text-foreground">{switchedOff}</span> switched off
              </span>
            ) : null}
          </p>
        </div>
        {paid ? (
          <div className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 sm:w-auto">
            <div className="sm:text-right">
              <div className="text-sm font-medium">{channel.label} channel</div>
              <div className="text-xs text-muted-foreground">
                {!providerConnected ? "Not available yet" : on ? "On for every template below" : "Off: nothing is sent"}
              </div>
            </div>
            <Switch
              label={`${channel.label} channel`}
              checked={on}
              disabled={!canEdit || isPending || !providerConnected}
              onChange={(next) => {
                setOn(next);
                startTransition(async () => {
                  const result = await setChannelMasterAction(channel.value as "sms" | "whatsapp_api", next);
                  setState(result);
                  if (!result.ok) setOn(!next);
                });
              }}
            />
          </div>
        ) : null}
      </div>

      {paid && !providerConnected ? (
        <p className="rounded-md bg-[var(--amber-bg)] px-3 py-2 text-sm text-[var(--amber)]">
          {channel.label} is not available yet: no provider is connected, so it cannot be switched on and nothing is sent on it. Email and
          WhatsApp links work today. You can still write and save these templates; they start sending once a provider is connected.
        </p>
      ) : null}
      {!canEdit ? (
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">You can read these templates but not change them.</p>
      ) : null}
      <Status state={state} />
    </div>
  );
}

/** SMS segments: 160 characters for plain text, 70 once any non-GSM character (₹, Malayalam, emoji) is used. */
function smsSegments(text: string): { segments: number; unicode: boolean } {
  const unicode = [...text].some((ch) => ch.charCodeAt(0) > 127);
  const single = unicode ? 70 : 160;
  const multi = unicode ? 67 : 153;
  return { segments: text.length <= single ? 1 : Math.ceil(text.length / multi), unicode };
}

function Preview({ channel, subject, body, entityName }: { channel: ChannelDef; subject: string; body: string; entityName: string }) {
  const renderedBody = renderSample(body, entityName);

  if (channel.value === "email") {
    const renderedSubject = renderSample(subject, entityName);
    return (
      <div className="overflow-hidden rounded-lg border bg-card text-sm">
        <div className="border-b px-4 py-2 text-xs text-muted-foreground">
          <div className="truncate">
            <span className="text-foreground">From:</span> ShiftDesk &lt;notifications@shiftdesk.in&gt;
          </div>
          <div className="truncate">
            <span className="text-foreground">Subject:</span> {renderedSubject}
          </div>
        </div>
        <div className="bg-[var(--navy)] px-4 py-2.5 font-heading text-sm font-semibold text-white">ShiftDesk</div>
        <div className="flex flex-col gap-3 px-4 py-4">
          <div className="font-heading font-semibold">{renderedSubject}</div>
          <div className="whitespace-pre-wrap break-words leading-relaxed text-muted-foreground">{renderedBody}</div>
          <span className="inline-block w-fit rounded-md bg-[var(--navy)] px-3 py-1.5 text-xs font-medium text-white">Open in ShiftDesk</span>
        </div>
      </div>
    );
  }

  const { segments, unicode } = smsSegments(renderedBody);
  return (
    <div className="flex flex-col gap-2">
      {/* WhatsApp's own chat wallpaper and outgoing-bubble colours, so the preview reads as WhatsApp at a glance. */}
      <div className={cn("rounded-lg p-3", channel.value === "sms" ? "bg-muted" : "bg-[#efeae2]")}>
        <div
          className={cn(
            "ml-auto max-w-[92%] whitespace-pre-wrap break-words px-3 py-2 text-sm leading-relaxed",
            channel.value === "sms" ? "rounded-2xl rounded-br-sm border bg-card" : "rounded-xl rounded-tr-sm bg-[#d9fdd3] text-[#111b21]",
          )}
        >
          {renderedBody}
        </div>
      </div>
      {channel.value === "sms" ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-mono">{renderedBody.length}</span> characters · <span className="font-mono">{segments}</span>{" "}
          {segments > 1 ? "SMS segments" : "SMS segment"}
          {unicode ? ". ₹ or non-English text cuts each segment to 70 characters." : ""}
        </p>
      ) : null}
    </div>
  );
}

export function TemplateEditor({ channel, row, canEdit, entityName }: { channel: ChannelDef; row: TemplateRow; canEdit: boolean; entityName: string }) {
  const { def } = row;
  const [subject, setSubject] = useState(row.subject ?? "");
  const [body, setBody] = useState(row.body);
  const [enabled, setEnabled] = useState(row.enabled);
  // What was last saved, so "Unsaved changes" clears on save without remounting the editor (which would close it).
  const [saved, setSaved] = useState({ subject: row.subject ?? "", body: row.body, enabled: row.enabled });
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(async (prev, formData) => {
    const result = await saveChannelTemplateAction(prev, formData);
    if (result.ok) {
      setSaved({
        subject: String(formData.get("subject") ?? "").trim(),
        body: String(formData.get("body") ?? "").trim(),
        enabled: channel.perTemplateSwitch ? formData.get("enabled") === "on" : true,
      });
      setSubject((v) => v.trim());
      setBody((v) => v.trim());
    }
    return result;
  }, null);
  const [previewState, previewAction, previewPending] = useActionState<FormState | null, FormData>(sendPreviewEmailAction, null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastFocused = useRef<"subject" | "body">("body");
  const failed = state && !state.ok ? state : null;
  const readOnly = !canEdit || isPending;
  const unknown = unknownPlaceholders(`${subject} ${body}`, def.placeholders);
  const dirty = subject !== saved.subject || body !== saved.body || enabled !== saved.enabled;
  const isDefault = body.trim() === def.body.trim() && (!channel.hasSubject || subject.trim() === (def.subject ?? ""));

  const insert = (name: string) => {
    const token = `{{${name}}}`;
    const useSubject = lastFocused.current === "subject" && channel.hasSubject;
    const target = useSubject ? subjectRef.current : bodyRef.current;
    const value = useSubject ? subject : body;
    const start = target?.selectionStart ?? value.length;
    const end = target?.selectionEnd ?? value.length;
    (useSubject ? setSubject : setBody)(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <details className="group border-b last:border-b-0 open:bg-[var(--surface-sunken)]">
      <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3.5 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("font-medium", channel.perTemplateSwitch && !row.enabled && "text-muted-foreground")}>{def.label}</span>
            {row.customised ? <Badge>Edited</Badge> : null}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground/80">Sent when:</span> {def.trigger.replace(/\.$/, "")}.{" "}
            <span className="font-medium text-foreground/80">To:</span> {def.recipients}.
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-2 pt-0.5">
          {channel.perTemplateSwitch ? (
            <Badge tone={row.enabled ? "positive" : "neutral"}>{row.enabled ? "On" : "Off"}</Badge>
          ) : (
            <Badge tone="positive">Always on</Badge>
          )}
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </span>
      </summary>

      <form action={formAction} className="flex flex-col gap-5 border-t px-4 pb-5 pt-4">
        <input type="hidden" name="channel" value={channel.value} />
        <input type="hidden" name="key" value={def.key} />
        <Status state={state} />

        {channel.perTemplateSwitch ? (
          <div className="flex items-center justify-between gap-4 rounded-lg border bg-card px-4 py-3">
            <div>
              <div className="text-sm font-medium">Send this {channel.label} message</div>
              <div className="text-xs text-muted-foreground">Off means this event sends no {channel.label}. Other channels carry on as set.</div>
            </div>
            <Switch name="enabled" label={`Send this ${channel.label} message`} checked={enabled} onChange={setEnabled} disabled={readOnly} />
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <Field label="Insert a placeholder" hint="Goes in at the cursor, in whichever box you were last typing in.">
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
                      {PLACEHOLDER_LABELS[name] ?? name} · {`{{${name}}}`}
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
                    readOnly={readOnly}
                  />
                )}
              </Field>
            ) : null}

            <Field
              label="Message"
              required
              error={failed?.fields?.body}
              hint={channel.value === "email" ? "A button linking to the request is added under it." : undefined}
            >
              {(p) => (
                <Textarea
                  {...p}
                  ref={bodyRef}
                  name="body"
                  rows={channel.value === "sms" ? 4 : 9}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onFocus={() => (lastFocused.current = "body")}
                  maxLength={channel.maxBody}
                  readOnly={readOnly}
                  className="font-mono text-xs leading-relaxed"
                />
              )}
            </Field>
            <div className="-mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              {unknown.length ? (
                <span className="text-[var(--red)]">
                  Can&apos;t be filled here, would go out as typed: <span className="font-mono">{unknown.map((u) => `{{${u}}}`).join(" ")}</span>
                </span>
              ) : (
                <span />
              )}
              <span className="font-mono">
                {body.length}/{channel.maxBody}
              </span>
            </div>

            {channel.hasProviderId ? (
              <Field
                label={channel.value === "sms" ? "DLT template ID" : "Approved template name"}
                error={failed?.fields?.providerTemplateId}
                hint={
                  channel.value === "sms"
                    ? "Indian SMS must match a template registered on DLT, word for word. Paste its ID once registered."
                    : "WhatsApp only delivers templates Meta has approved. Paste the approved name here."
                }
              >
                {(p) => (
                  <Input {...p} name="providerTemplateId" defaultValue={row.providerTemplateId ?? ""} maxLength={120} readOnly={readOnly} className="font-mono" />
                )}
              </Field>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-20 lg:self-start">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-sm font-semibold">Preview</h4>
              <span className="text-xs text-muted-foreground">Sample: Dr. Anjali Menon</span>
            </div>
            <Preview channel={channel} subject={subject} body={body} entityName={entityName} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          {dirty && canEdit ? <span className="mr-auto text-xs text-[var(--amber)]">Unsaved changes</span> : null}
          {channel.value === "email" ? (
            <Button type="submit" variant="outline" formAction={previewAction} disabled={previewPending}>
              <Send className="size-4" />
              {previewPending ? "Sending…" : "Email me a preview"}
            </Button>
          ) : null}
          {canEdit ? (
            <>
              <Button
                type="button"
                variant="ghost"
                disabled={readOnly || isDefault}
                onClick={() => {
                  setBody(def.body);
                  setSubject(def.subject ?? "");
                }}
              >
                <RotateCcw className="size-4" />
                Reset to default
              </Button>
              <Button type="submit" disabled={readOnly || !dirty}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </>
          ) : null}
        </div>
        <Status state={previewState} />
      </form>
    </details>
  );
}
