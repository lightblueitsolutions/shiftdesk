/**
 * Rounding rules and auto checkout settings (Ibrahim, 26 Nov 2026).
 *
 * Shared by the settings forms (client) and the attendance writer (server),
 * so it holds no server-only imports.
 *
 * Rounding: organisation default → branch override → permanent doctor's own.
 * Auto checkout: organisation default → branch override.
 * The database stores both as jsonb with snake_case keys; see
 * supabase/migrations/20261126170000_rounding_rules_and_auto_checkout.sql.
 */

import { DEFAULT_ROUNDING, roundOff, type RoundingRules } from "@/lib/timesheets/engine";

export { DEFAULT_ROUNDING, type RoundingRules };

const KEYS = [
  ["lateGrace", "late_grace"],
  ["lateStep", "late_step"],
  ["earlyOutGrace", "early_out_grace"],
  ["earlyOutStep", "early_out_step"],
  ["otGrace", "ot_grace"],
  ["otStep", "ot_step"],
] as const;

type Json = string | number | boolean | null | { [k: string]: Json | undefined } | Json[];

/** A stored jsonb rule set, or null when it is missing or malformed. */
export function rulesFromDb(value: unknown): RoundingRules | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  const out = {} as RoundingRules;
  for (const [k, db] of KEYS) {
    const n = o[db];
    if (typeof n !== "number" || !Number.isInteger(n)) return null;
    out[k] = n;
  }
  return out;
}

export function rulesToDb(r: RoundingRules): { [k: string]: Json } {
  return Object.fromEntries(KEYS.map(([k, db]) => [db, r[k]]));
}

/** Which rules apply to one shift. On-call doctors never use their own. */
export function resolveRules(input: {
  entity: unknown;
  branch: unknown;
  doctor: unknown;
  category: string | null | undefined;
}): RoundingRules {
  const own = input.category === "permanent" ? rulesFromDb(input.doctor) : null;
  return own ?? rulesFromDb(input.branch) ?? rulesFromDb(input.entity) ?? DEFAULT_ROUNDING;
}

export type AutoCheckout = {
  enabled: boolean;
  mode: "fixed_time" | "after_end";
  /** "HH:MM" on the organisation's clock, for fixed_time. */
  at: string;
  /** Minutes after the scheduled end, for after_end. */
  afterMinutes: number;
};

export const DEFAULT_AUTO_CHECKOUT: AutoCheckout = { enabled: false, mode: "after_end", at: "23:00", afterMinutes: 120 };

export function autoCheckoutFromDb(value: unknown): AutoCheckout | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const o = value as Record<string, unknown>;
  if (typeof o.enabled !== "boolean" || (o.mode !== "fixed_time" && o.mode !== "after_end")) return null;
  if (typeof o.at !== "string" || typeof o.after_minutes !== "number") return null;
  return { enabled: o.enabled, mode: o.mode, at: o.at, afterMinutes: o.after_minutes };
}

export function autoCheckoutToDb(a: AutoCheckout): { [k: string]: Json } {
  return { enabled: a.enabled, mode: a.mode, at: a.at, after_minutes: a.afterMinutes };
}

// Forms -----------------------------------------------------------------------

/** Field names the shared rule fields post. */
export const RULE_FIELDS = KEYS.map(([k]) => k);

type Parsed<T> = { ok: true; value: T } | { ok: false; fields: Record<string, string> };

export function parseRulesForm(formData: FormData): Parsed<RoundingRules> {
  const fields: Record<string, string> = {};
  const out = {} as RoundingRules;
  for (const [k] of KEYS) {
    const raw = String(formData.get(k) ?? "").trim();
    const n = Number(raw);
    const isStep = k.endsWith("Step");
    if (raw === "" || !Number.isInteger(n)) fields[k] = "Enter whole minutes.";
    else if (isStep && (n < 1 || n > 240)) fields[k] = "From 1 to 240 minutes.";
    else if (!isStep && (n < 0 || n > 240)) fields[k] = "From 0 to 240 minutes.";
    else out[k] = n;
  }
  return Object.keys(fields).length ? { ok: false, fields } : { ok: true, value: out };
}

export function parseAutoCheckoutForm(formData: FormData): Parsed<AutoCheckout> {
  const fields: Record<string, string> = {};
  const enabled = formData.get("acEnabled") === "on";
  const mode = formData.get("acMode") === "fixed_time" ? "fixed_time" : "after_end";
  const at = String(formData.get("acAt") ?? "").trim().slice(0, 5);
  const hours = Number(String(formData.get("acAfterHours") ?? "0").trim() || "0");
  const mins = Number(String(formData.get("acAfterMinutes") ?? "0").trim() || "0");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(at)) fields.acAt = "Choose a time.";
  if (!Number.isInteger(hours) || hours < 0 || hours > 24) fields.acAfterHours = "From 0 to 24 hours.";
  if (!Number.isInteger(mins) || mins < 0 || mins > 59) fields.acAfterMinutes = "From 0 to 59 minutes.";
  const afterMinutes = hours * 60 + mins;
  if (!fields.acAfterHours && !fields.acAfterMinutes && afterMinutes > 1440) fields.acAfterHours = "At most 24 hours.";
  return Object.keys(fields).length
    ? { ok: false, fields }
    : { ok: true, value: { enabled, mode, at: at || "23:00", afterMinutes } };
}

// Plain-English previews ------------------------------------------------------

function bands(grace: number, step: number, count = 3): { from: number; to: number; minutes: number }[] {
  const out = [{ from: 0, to: grace, minutes: 0 }];
  for (let i = 1; i < count; i++) {
    const from = grace + (i - 1) * step + 1;
    out.push({ from, to: grace + i * step, minutes: roundOff(from, grace, step) });
  }
  return out;
}

const span = (b: { from: number; to: number }) => `${b.from}–${b.to} min`;

export function describeRules(r: RoundingRules): { late: string; earlyOut: string; ot: string } {
  const cut = (grace: number, step: number) =>
    bands(grace, step)
      .map((b) => (b.minutes === 0 ? `${span(b)}: no cut` : `${span(b)}: ${b.minutes} min cut`))
      .join(" · ") + " · and so on";
  const ot = bands(r.otGrace, r.otStep)
    .map((b) => (b.minutes === 0 ? `${span(b)}: no overtime` : `${span(b)}: ${b.minutes} min overtime`))
    .join(" · ");
  return { late: cut(r.lateGrace, r.lateStep), earlyOut: cut(r.earlyOutGrace, r.earlyOutStep), ot: `${ot} · and so on` };
}

export function describeAutoCheckout(a: AutoCheckout): string {
  if (!a.enabled) return "Off: open check-ins stay open until someone checks out or regularises.";
  if (a.mode === "fixed_time") return `Every open check-in is closed at ${a.at}, the first one after the shift's scheduled end.`;
  const h = Math.floor(a.afterMinutes / 60);
  const m = a.afterMinutes % 60;
  const gap = [h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ") || "0 min";
  return `Every open check-in is closed ${gap} after the shift's scheduled end.`;
}
