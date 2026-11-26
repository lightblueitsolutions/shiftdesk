"use client";

import { useState } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  describeAutoCheckout,
  describeRules,
  type AutoCheckout,
  type RoundingRules,
} from "@/lib/attendance-rules";

type Errors = (name: string) => string | undefined;
type Values = Record<string, string | undefined>;

function num(values: Values, name: string, stored: number): string {
  return values[name] ?? String(stored);
}

/**
 * The six rounding numbers with a live plain-English preview, so whoever
 * sets them sees "21–50 min: 30 min cut" instead of having to work it out.
 */
export function RoundingFields({
  defaults,
  values = {},
  err,
  disabled,
}: {
  defaults: RoundingRules;
  values?: Values;
  err: Errors;
  disabled: boolean;
}) {
  const [r, setR] = useState<RoundingRules>(() => ({
    lateGrace: Number(num(values, "lateGrace", defaults.lateGrace)),
    lateStep: Number(num(values, "lateStep", defaults.lateStep)),
    earlyOutGrace: Number(num(values, "earlyOutGrace", defaults.earlyOutGrace)),
    earlyOutStep: Number(num(values, "earlyOutStep", defaults.earlyOutStep)),
    otGrace: Number(num(values, "otGrace", defaults.otGrace)),
    otStep: Number(num(values, "otStep", defaults.otStep)),
  }));
  const valid = Object.values(r).every((n) => Number.isInteger(n) && n >= 0) && r.lateStep > 0 && r.earlyOutStep > 0 && r.otStep > 0;
  const preview = valid ? describeRules(r) : null;

  const input = (name: keyof RoundingRules, label: string, hint?: string) => (
    <Field label={label} required hint={hint} error={err(name)}>
      {(p) => (
        <Input
          {...p}
          name={name}
          type="number"
          inputMode="numeric"
          min={name.endsWith("Step") ? 1 : 0}
          max={240}
          defaultValue={num(values, name, defaults[name])}
          onChange={(e) => setR((prev) => ({ ...prev, [name]: Number(e.target.value) }))}
          disabled={disabled}
          required
        />
      )}
    </Field>
  );

  const group = (title: string, body: React.ReactNode, line: string | undefined) => (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="grid gap-5 sm:grid-cols-2">{body}</div>
      {line ? <p className="text-sm text-muted-foreground">{line}</p> : null}
    </div>
  );

  return (
    <>
      {group(
        "Late arrival",
        <>
          {input("lateGrace", "No cut up to (minutes late)", "Arriving early never earns extra; pay starts at the scheduled start.")}
          {input("lateStep", "Then cut in steps of (minutes)")}
        </>,
        preview?.late,
      )}
      {group(
        "Early check-out",
        <>
          {input("earlyOutGrace", "No cut up to (minutes early)")}
          {input("earlyOutStep", "Then cut in steps of (minutes)")}
        </>,
        preview?.earlyOut,
      )}
      {group(
        "Overtime",
        <>
          {input("otGrace", "No overtime up to (minutes after the end)")}
          {input("otStep", "Then paid in steps of (minutes)")}
        </>,
        preview?.ot,
      )}
      <p className="text-sm text-muted-foreground sm:col-span-2">
        The monthly late waiver still applies: a late past the free minutes uses one waiver while any are left, and is cut
        only after they run out.
      </p>
    </>
  );
}

export function AutoCheckoutFields({
  defaults,
  values = {},
  err,
  disabled,
}: {
  defaults: AutoCheckout;
  values?: Values;
  err: Errors;
  disabled: boolean;
}) {
  const [a, setA] = useState<AutoCheckout>(() => ({
    enabled: values.acEnabled !== undefined ? values.acEnabled === "on" : defaults.enabled,
    mode: (values.acMode as AutoCheckout["mode"]) ?? defaults.mode,
    at: values.acAt ?? defaults.at,
    afterMinutes:
      values.acAfterHours !== undefined
        ? Number(values.acAfterHours || 0) * 60 + Number(values.acAfterMinutes || 0)
        : defaults.afterMinutes,
  }));

  return (
    <>
      <label className="flex items-start gap-3 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="acEnabled"
          checked={a.enabled}
          onChange={(e) => setA({ ...a, enabled: e.target.checked })}
          disabled={disabled}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        <span>
          <span className="font-medium">Check out automatically</span>
          <span className="block text-muted-foreground">
            Closes a check-in nobody closed. Pay stops at the scheduled end: overtime is only paid if the doctor files a
            regularisation with the real time.
          </span>
        </span>
      </label>
      {a.enabled ? (
        <>
          <Field label="When" required error={err("acMode")}>
            {(p) => (
              <Select
                {...p}
                name="acMode"
                value={a.mode}
                onChange={(e) => setA({ ...a, mode: e.target.value as AutoCheckout["mode"] })}
                disabled={disabled}
              >
                <option value="after_end">A set time after the shift ends</option>
                <option value="fixed_time">At a fixed time every day</option>
              </Select>
            )}
          </Field>
          {a.mode === "fixed_time" ? (
            <Field label="Check out at" required hint="Uses the first time this comes round after the shift's end." error={err("acAt")}>
              {(p) => (
                <Input {...p} type="time" name="acAt" value={a.at} onChange={(e) => setA({ ...a, at: e.target.value })} disabled={disabled} required />
              )}
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Hours after the end" required error={err("acAfterHours")}>
                {(p) => (
                  <Input
                    {...p}
                    type="number"
                    inputMode="numeric"
                    name="acAfterHours"
                    min={0}
                    max={24}
                    value={Math.floor(a.afterMinutes / 60)}
                    onChange={(e) => setA({ ...a, afterMinutes: Number(e.target.value || 0) * 60 + (a.afterMinutes % 60) })}
                    disabled={disabled}
                  />
                )}
              </Field>
              <Field label="Minutes" required error={err("acAfterMinutes")}>
                {(p) => (
                  <Input
                    {...p}
                    type="number"
                    inputMode="numeric"
                    name="acAfterMinutes"
                    min={0}
                    max={59}
                    value={a.afterMinutes % 60}
                    onChange={(e) => setA({ ...a, afterMinutes: Math.floor(a.afterMinutes / 60) * 60 + Number(e.target.value || 0) })}
                    disabled={disabled}
                  />
                )}
              </Field>
            </div>
          )}
        </>
      ) : null}
      {/* Keep the hidden values posting while the controls are folded away. */}
      {!a.enabled || a.mode === "after_end" ? <input type="hidden" name="acAt" value={a.at} /> : null}
      {!a.enabled ? <input type="hidden" name="acMode" value={a.mode} /> : null}
      {!a.enabled || a.mode === "fixed_time" ? (
        <>
          <input type="hidden" name="acAfterHours" value={Math.floor(a.afterMinutes / 60)} />
          <input type="hidden" name="acAfterMinutes" value={a.afterMinutes % 60} />
        </>
      ) : null}
      <p className="text-sm text-muted-foreground sm:col-span-2">{describeAutoCheckout(a)}</p>
    </>
  );
}

/**
 * A "use my own settings here" switch that folds its fields away while off,
 * for branch and doctor overrides.
 */
export function OverrideToggle({
  name,
  label,
  offHint,
  defaultOn,
  disabled,
  children,
}: {
  name: string;
  label: string;
  offHint: string;
  defaultOn: boolean;
  disabled: boolean;
  children: React.ReactNode;
}) {
  const [on, setOn] = useState(defaultOn);
  return (
    <div className="flex flex-col gap-5 sm:col-span-2">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name={name}
          checked={on}
          onChange={(e) => setOn(e.target.checked)}
          disabled={disabled}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        <span>
          <span className="font-medium">{label}</span>
          {!on ? <span className="block text-muted-foreground">{offHint}</span> : null}
        </span>
      </label>
      {on ? <div className="grid gap-5 sm:grid-cols-2">{children}</div> : null}
    </div>
  );
}
