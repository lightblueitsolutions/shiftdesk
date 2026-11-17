import { z } from "zod";

/**
 * Every phone number in ShiftDesk is Indian and stored as "+91" plus ten
 * digits (the database checks this). Typed values may carry spaces, dashes,
 * a leading 0, 91 or +91; all of those normalise to the same stored form.
 */
export function toIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  const national = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^\d{10}$/.test(national) ? `+91${national}` : "invalid";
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
    const p = toIndianPhone(v ?? "");
    if (p === "invalid") {
      ctx.addIssue({ code: "custom", message: "Enter a 10-digit number after +91." });
      return z.NEVER;
    }
    return p;
  });

export const requiredMobile = z.string().transform((v, ctx) => {
  const p = toIndianPhone(v);
  if (!p || p === "invalid" || !/^\+91[6-9]/.test(p)) {
    ctx.addIssue({ code: "custom", message: "Enter a 10-digit mobile number after +91." });
    return z.NEVER;
  }
  return p;
});
