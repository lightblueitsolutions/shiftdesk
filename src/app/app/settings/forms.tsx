"use client";

import Link from "next/link";
import { useActionState } from "react";

import { AutoCheckoutFields, RoundingFields } from "@/components/settings/attendance-rule-fields";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Field, FormError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Select } from "@/components/ui/select";
import type { FormState } from "@/lib/forms";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { saveAttendanceRulesAction, saveMcpAction, saveOrganisationAction, saveRequestsAction, saveWageAction } from "@/lib/settings/actions";
import { MCP_URL } from "@/lib/brand";
import type { OrgSettings, RuleOverrides } from "@/lib/settings/data";

function useForm(action: (p: FormState | null, f: FormData) => Promise<FormState>) {
  const [state, formAction, isPending] = useActionState<FormState | null, FormData>(action, null);
  const failed = state && !state.ok ? state : null;
  return { formAction, isPending, failed, err: (n: string) => failed?.fields?.[n], v: failed?.values ?? {} };
}

function Save({ pending }: { pending: boolean }) {
  return (
    <div className="flex justify-end">
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </div>
  );
}

export function OrganisationForm({ s, zones }: { s: OrgSettings; zones: string[] }) {
  const { formAction, isPending, failed, err, v } = useForm(saveOrganisationAction);
  const text = (name: keyof OrgSettings & string, label: string, opts: { required?: boolean; type?: string; hint?: string } = {}) => (
    <Field label={label} required={opts.required} hint={opts.hint} error={err(name)}>
      {(p) => (
        <Input
          {...p}
          name={name}
          type={opts.type ?? "text"}
          defaultValue={v[name] ?? String(s[name] ?? "")}
          disabled={isPending}
        />
      )}
    </Field>
  );
  const phone = (name: "superAdminPhone" | "supportPhone", label: string) => (
    <Field label={label} error={err(name)}>
      {(p) => <PhoneInput {...p} name={name} defaultValue={v[name] ?? s[name]} disabled={isPending} />}
    </Field>
  );
  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <h2 className="text-base font-semibold sm:col-span-2">Legal identity</h2>
          {text("legalName", "Company name", { required: true })}
          {text("tradeName", "Trade name")}
          {text("entityType", "Entity type", { hint: "e.g. Private Limited, LLP, Proprietorship" })}
          {text("cinLlpin", "CIN / LLPIN")}
          {text("incorporationDate", "Incorporation date", { type: "date" })}
          {text("pan", "PAN")}
        </CardContent>
      </Card>
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <h2 className="text-base font-semibold sm:col-span-2">Contact</h2>
          {text("superAdminEmail", "Super admin email", { required: true, type: "email" })}
          {phone("superAdminPhone", "Super admin phone")}
          {text("supportEmail", "Support email", { type: "email" })}
          {phone("supportPhone", "Support phone")}
          {text("website", "Website")}
          <Field label="Time zone" required error={err("timezone")} hint="Every date in ShiftDesk is read in this zone.">
            {(p) => (
              <Select {...p} name="timezone" defaultValue={v.timezone ?? s.timezone} disabled={isPending}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Currency" required error={err("currencyCode")} hint="Every amount shown in ShiftDesk, including the shift pay pop-up, is formatted in this currency.">
            {(p) => (
              <Select {...p} name="currencyCode" defaultValue={v.currencyCode ?? s.currencyCode} disabled={isPending}>
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <h2 className="text-base font-semibold sm:col-span-2">Attendance</h2>
          <Field
            label="Forgotten check-out warning (hours)"
            required
            error={err("checkinOverdueHours")}
            hint="A shift left open this long prompts the doctor to regularise it instead of checking out as normal."
          >
            {(p) => (
              <Input
                {...p}
                name="checkinOverdueHours"
                type="number"
                step="1"
                min="1"
                max="72"
                defaultValue={v.checkinOverdueHours ?? String(s.checkinOverdueHours)}
                disabled={isPending}
              />
            )}
          </Field>
          <Field
            label="Live check-in window (minutes)"
            required
            error={err("checkinWindowMinutes")}
            hint={'How long after the scheduled start "Check in now" stays offered. A 7:30 start with 120 minutes closes it at 9:30; after that, check-in still works through "Enter time".'}
          >
            {(p) => (
              <Input
                {...p}
                name="checkinWindowMinutes"
                type="number"
                step="1"
                min="5"
                max="1440"
                defaultValue={v.checkinWindowMinutes ?? String(s.checkinWindowMinutes)}
                disabled={isPending}
              />
            )}
          </Field>
          <Field
            label="Backdated entry limit (days)"
            required
            error={err("backdateMaxDays")}
            hint='How many days in the past a counter-typed check-in/out may date a shift. 0 = same day only.'
          >
            {(p) => (
              <Input
                {...p}
                name="backdateMaxDays"
                type="number"
                step="1"
                min="0"
                max="90"
                defaultValue={v.backdateMaxDays ?? String(s.backdateMaxDays)}
                disabled={isPending}
              />
            )}
          </Field>
          <div className="sm:col-span-2">
            <Toggle
              name="allowDeletePublishedShifts"
              label="Allow deleting a shift after it's published"
              hint="Off by default. A draft can always be removed from the roster; this only governs a shift that's already visible to the doctor. When on, removing one still notifies the doctor and is blocked if it already has a recorded check-in."
              defaultChecked={"allowDeletePublishedShifts" in v ? v.allowDeletePublishedShifts === "on" : s.allowDeletePublishedShifts}
              disabled={isPending}
            />
          </div>
          <div className="sm:col-span-2">
            <Toggle
              name="whatsappLinkRequiresPublished"
              label="Only WhatsApp a doctor once their shift is published"
              hint="Off by default. On: the WhatsApp link and Copy message button on a shift only show once it's published, so a doctor is never contacted about a shift that could still change. Off: both show for a draft too, same as today."
              defaultChecked={"whatsappLinkRequiresPublished" in v ? v.whatsappLinkRequiresPublished === "on" : s.whatsappLinkRequiresPublished}
              disabled={isPending}
            />
          </div>
        </CardContent>
      </Card>
      <Save pending={isPending} />
    </form>
  );
}

export function WageForm({ s }: { s: OrgSettings }) {
  const { formAction, isPending, failed, err, v } = useForm(saveWageAction);
  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <Field
            label="Default TDS rate (%)"
            required
            error={err("defaultTdsRate")}
            hint="Section 194J. Applied to every doctor without their own rate, from the next calculation."
          >
            {(p) => (
              <Input
                {...p}
                name="defaultTdsRate"
                type="number"
                step="0.01"
                min="0"
                max="100"
                defaultValue={v.defaultTdsRate ?? String(s.defaultTdsRate)}
                disabled={isPending}
              />
            )}
          </Field>
          <p className="text-sm text-muted-foreground sm:col-span-2">
            Hourly rates are set per doctor and branch on each doctor&apos;s profile. A locked month keeps the rate it was calculated with.
          </p>
          <div className="sm:col-span-2">
            <Toggle
              name="applyTdsToOncall"
              label="Apply TDS to on-call doctors"
              hint="On by default, so no existing pay changes unless you turn it off. Off: no on-call doctor is deducted TDS, whatever their rate. Either way, a doctor can be excluded individually on their profile."
              defaultChecked={"applyTdsToOncall" in v ? v.applyTdsToOncall === "on" : s.applyTdsToOncall}
              disabled={isPending}
            />
          </div>
        </CardContent>
      </Card>
      <Save pending={isPending} />
    </form>
  );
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

export function McpForm({ s }: { s: OrgSettings }) {
  const { formAction, isPending, failed } = useForm(saveMcpAction);
  return (
    <form action={formAction} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <h2 className="text-base font-semibold">MCP</h2>
          <Toggle
            name="mcpEnabled"
            label="Allow MCP"
            hint="Users can connect an AI app (Claude, ChatGPT and others) to their own login. The AI sees only what that login can see, read-only. Choose which roles may use it in Role Master."
            defaultChecked={s.mcpEnabled}
            disabled={isPending}
          />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">MCP link</span>
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-md border bg-muted/50 px-3 py-2 font-mono text-sm">{MCP_URL}</code>
              <CopyButton text={MCP_URL} label="Copy link" />
            </div>
            <p className="text-sm text-muted-foreground">Users paste this into their AI app and sign in with their ShiftDesk login.</p>
          </div>
        </CardContent>
      </Card>
      <Save pending={isPending} />
    </form>
  );
}

export function RequestsForm({ s }: { s: OrgSettings }) {
  const { formAction, isPending, failed } = useForm(saveRequestsAction);
  return (
    <form action={formAction} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <h2 className="text-base font-semibold">Shift swap</h2>
          <Toggle name="swapEnabled" label="Allow shift swaps" hint="Two doctors exchange shifts." defaultChecked={s.swapEnabled} disabled={isPending} />
          <Toggle
            name="swapNeedsCounterparty"
            label="The other doctor must accept"
            hint="The swap waits for the doctor being asked."
            defaultChecked={s.swapNeedsCounterparty}
            disabled={isPending}
          />
          <Toggle
            name="swapNeedsApprover"
            label="An approver must sign off"
            hint="The roster only changes after an approver approves."
            defaultChecked={s.swapNeedsApprover}
            disabled={isPending}
          />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-5 pt-6">
          <h2 className="text-base font-semibold">Open shift offers</h2>
          <Toggle
            name="offerEnabled"
            label="Allow open shift offers"
            hint="A shift is posted for eligible doctors to claim; the first valid claim wins."
            defaultChecked={s.offerEnabled}
            disabled={isPending}
          />
          <label className="flex max-w-sm flex-col gap-1.5 text-sm">
            <span className="font-medium">Who may post an offer</span>
            <Select name="offerInitiator" defaultValue={s.offerInitiator} disabled={isPending}>
              <option value="both">Doctors and staff</option>
              <option value="staff_only">Staff only</option>
              <option value="doctor_only">Doctors only</option>
            </Select>
          </label>
        </CardContent>
      </Card>
      <Save pending={isPending} />
    </form>
  );
}

export function AttendanceRulesForm({ s, overrides }: { s: OrgSettings; overrides: RuleOverrides }) {
  const { formAction, isPending, failed, err, v } = useForm(saveAttendanceRulesAction);
  return (
    <form action={formAction} key={failed ? JSON.stringify(failed.values) : "initial"} className="flex flex-col gap-6">
      {failed ? <FormError>{failed.error}</FormError> : null}
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h2 className="text-base font-semibold">Rounding rules</h2>
            <p className="text-sm text-muted-foreground">
              Used for every doctor, permanent and on-call. A branch can set its own on its Branch Master page, and a
              permanent doctor can have their own on their profile. Changes apply to check-ins recorded from now on.
            </p>
          </div>
          <RoundingFields defaults={s.roundingRules} values={v} err={err} disabled={isPending} />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h2 className="text-base font-semibold">Auto checkout</h2>
            <p className="text-sm text-muted-foreground">A branch can set its own on its Branch Master page. Checked every 5 minutes.</p>
          </div>
          <AutoCheckoutFields defaults={s.autoCheckout} values={v} err={err} disabled={isPending} />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 text-sm">
          <h2 className="text-base font-semibold">Where these are overridden</h2>
          {overrides.branches.length === 0 && overrides.doctors.length === 0 ? (
            <p className="text-muted-foreground">Nowhere: every branch and doctor follows the rules above.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {overrides.branches.map((b) => (
                <li key={b.id}>
                  <Link href={`/app/branches/${b.id}`} className="font-medium text-primary hover:underline">
                    {b.name}
                  </Link>{" "}
                  <span className="text-muted-foreground">
                    (branch: {[b.rounding ? "rounding" : "", b.autoCheckout ? "auto checkout" : ""].filter(Boolean).join(" and ")})
                  </span>
                </li>
              ))}
              {overrides.doctors.map((d) => (
                <li key={d.id}>
                  <Link href={`/app/doctors/${d.id}`} className="font-medium text-primary hover:underline">
                    {d.name}
                  </Link>{" "}
                  <span className="text-muted-foreground">(own rounding)</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Save pending={isPending} />
    </form>
  );
}
