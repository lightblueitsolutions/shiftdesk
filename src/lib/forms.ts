import type { z } from "zod";

/**
 * What every form action returns when it does not redirect.
 *
 * `fields` maps a field name to its message so the form can mark exactly the
 * inputs that are wrong, and `values` echoes the submission back so a failed
 * save never makes anyone retype what they had entered.
 */
export type FormState =
  | { ok: true; message?: string }
  | {
      ok: false;
      error: string;
      fields?: Record<string, string>;
      values?: Record<string, string>;
      /** Set when the save needs an explicit "yes, proceed" before it can go through. */
      confirm?: string;
    };

/** The first message for each field, keyed by the field's name. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !(key in out)) out[key] = issue.message;
  }
  return out;
}

/**
 * Every string field of a submission, for echoing back on failure.
 *
 * A field submitted more than once — a group of checkboxes — is joined with
 * commas; read it back with `echoedList`.
 */
export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || key.startsWith("$")) continue;
    out[key] = key in out ? `${out[key]},${value}` : value;
  }
  return out;
}

/** The values of a repeated field from an echoed submission. */
export function echoedList(values: Record<string, string> | undefined, key: string): string[] {
  const raw = values?.[key];
  return raw ? raw.split(",") : [];
}
