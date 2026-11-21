/**
 * Pure template definitions and helpers — no server-only imports, so the
 * Settings → Notifications client form can read `TEMPLATE_DEFS` directly.
 * Per-entity reads/writes against `message_templates` live in
 * `lib/notifications/templates-data.ts` instead.
 */
import { PRODUCT_NAME } from "@/lib/brand";

export type TemplateKey = "push_shift_assigned" | "push_leave_decision" | "push_swap_decision" | "push_offer_decision" | "whatsapp_open_shift";

export type TemplateChannel = "push" | "whatsapp";

export const TEMPLATE_DEFS: { key: TemplateKey; channel: TemplateChannel; label: string; placeholders: string[]; default: string }[] = [
  {
    key: "push_shift_assigned",
    channel: "push",
    label: "Schedule published",
    placeholders: ["doctor_name", "brand_name", "entity_name"],
    default: "A roster change you're part of has just been published. Open My Schedule to see what's new.",
  },
  {
    key: "push_leave_decision",
    channel: "push",
    label: "Leave decision",
    placeholders: ["doctor_name", "decision", "date_range", "brand_name", "entity_name"],
    default: "Your leave request was {{decision}}. {{date_range}}",
  },
  {
    key: "push_swap_decision",
    channel: "push",
    label: "Shift swap decision",
    placeholders: ["doctor_name", "decision", "brand_name", "entity_name"],
    default: "Your shift swap was {{decision}}. Open the request to see details.",
  },
  {
    key: "push_offer_decision",
    channel: "push",
    label: "Open-shift claim decision",
    placeholders: ["doctor_name", "decision", "brand_name", "entity_name"],
    default: "Your shift claim was {{decision}}. Open the request to see details.",
  },
  {
    key: "whatsapp_open_shift",
    channel: "whatsapp",
    label: "Open shift available",
    placeholders: ["weekday", "date", "shift_name", "start_time", "end_time", "pay_rate", "total_hours", "pay_type", "brand_name", "entity_name"],
    default:
      "Dear Doctor,\n\n{{shift_name}} shift on {{weekday}}, {{date}}, from {{start_time}} to {{end_time}}, is available as an open shift. Claim first for preference.\n\nPay rate per hour: {{pay_rate}}\nTotal hours: {{total_hours}}\nPay type: {{pay_type}}\n\n{{brand_name}} · {{entity_name}}",
  },
];

export function defaultBody(key: TemplateKey): string {
  return TEMPLATE_DEFS.find((t) => t.key === key)?.default ?? "";
}

/** Replaces every {{placeholder}} the caller supplied a value for; leaves any others as-is. */
export function renderTemplate(body: string, vars: Record<string, string>): string {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => (name in vars ? vars[name] : match));
}

export function brandVars(entityName: string): { brand_name: string; entity_name: string } {
  return { brand_name: PRODUCT_NAME, entity_name: entityName };
}

/** A short name for a shift from its start time, for the WhatsApp open-shift message's {{shift_name}}. */
export function shiftTypeName(start: string): string {
  const hour = Number(start.slice(0, 2));
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

/** Hours between two "HH:MM" times, wrapping past midnight for an overnight shift. */
export function shiftHours(start: string, end: string): number {
  const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  let minutes = toMinutes(end) - toMinutes(start);
  if (minutes <= 0) minutes += 24 * 60;
  return Math.round((minutes / 60) * 10) / 10;
}
