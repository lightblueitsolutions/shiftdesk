import { z } from "zod";

/**
 * LBIT v6.1 §12.4: phone numbers are general E.164 (+ country code, 7-15
 * digits total), not India-only. The database checks this with the same
 * pattern. +91 remains the default country everywhere a number is typed
 * without an explicit "+", so existing behaviour is unchanged for India.
 *
 * The shared `PhoneInput` component does not yet offer a UI to pick a
 * different country (tracked as follow-up); until it does, values that
 * already carry their own "+<country>" prefix (e.g. pasted) are still
 * accepted and validated generally.
 */
const E164 = /^\+[1-9][0-9]{6,14}$/;

export function toE164Phone(raw: string, defaultCountry = "+91"): string | null | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("+")) {
    const candidate = `+${trimmed.slice(1).replace(/\D/g, "")}`;
    return E164.test(candidate) ? candidate : "invalid";
  }

  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  if (defaultCountry === "+91") {
    // Back-compat: a bare number may carry a leading 0, 91 or nothing.
    const national = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
    const candidate = `+91${national}`;
    return E164.test(candidate) ? candidate : "invalid";
  }

  const candidate = `${defaultCountry}${digits}`;
  return E164.test(candidate) ? candidate : "invalid";
}

/** @deprecated kept for existing callers; same as `toE164Phone(raw, "+91")`. */
export function toIndianPhone(raw: string): string | null | "invalid" {
  return toE164Phone(raw, "+91");
}

/** The ten digits after +91, for showing in an input that already prints the prefix. */
export function nationalPart(stored: string | null | undefined): string {
  if (!stored) return "";
  return stored.replace(/^\+?91(?=\d{10}$)/, "");
}

/** A wa.me link for a stored number. */
export function whatsAppHref(stored: string, text?: string): string {
  const base = `https://wa.me/${stored.replace(/\D/g, "").replace(/^(?=\d{10}$)/, "91")}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export const optionalPhone = z
  .string()
  .optional()
  .transform((v, ctx) => {
    const p = toE164Phone(v ?? "");
    if (p === "invalid") {
      ctx.addIssue({ code: "custom", message: "Enter a 10-digit number after +91, or a full number starting with +." });
      return z.NEVER;
    }
    return p;
  });

// Previously required an Indian mobile prefix (+91 followed by 6-9); now
// general E.164, matching the database's generalised check (§12.4).
export const requiredMobile = z.string().transform((v, ctx) => {
  const p = toE164Phone(v);
  if (!p || p === "invalid") {
    ctx.addIssue({ code: "custom", message: "Enter a 10-digit mobile number after +91, or a full number starting with +." });
    return z.NEVER;
  }
  return p;
});
