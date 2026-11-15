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

/** Every string field of a submission, for echoing back on failure. */
export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$")) out[key] = value;
  }
  return out;
}
