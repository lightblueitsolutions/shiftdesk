/**
 * Message Templates: the four channels and every built-in template on each.
 *
 * Pure data with no server imports, so the Settings screen can render it.
 * Event templates are derived from the notification event catalogue
 * (`lib/notifications/events.ts`), so the wording that already shipped is
 * exactly what each channel starts from, and a new event appears on every
 * channel automatically.
 */
import { COMMON_PLACEHOLDERS, EVENT_DEFS, type EventDef, type EventGroup } from "@/lib/notifications/events";
import { renderTemplate, TEMPLATE_DEFS } from "@/lib/notifications/templates";

export type Channel = "email" | "whatsapp" | "whatsapp_api" | "sms";

export type ChannelDef = {
  value: Channel;
  label: string;
  /** One line for the tab. */
  blurb: string;
  /** Whether each template can be switched off. WhatsApp link templates can't (Ibrahim's rule). */
  perTemplateSwitch: boolean;
  /** Whether the whole channel has a master on/off. */
  masterSwitch: boolean;
  /** Whether a template has a subject line. */
  hasSubject: boolean;
  /** Whether a template carries the provider's own template id (DLT id / approved WhatsApp template name). */
  hasProviderId: boolean;
  maxBody: number;
};

export const CHANNELS: ChannelDef[] = [
  {
    value: "email",
    label: "Email",
    blurb: "Sent automatically when the event happens, from notifications@shiftdesk.in.",
    perTemplateSwitch: true,
    masterSwitch: false,
    hasSubject: true,
    hasProviderId: false,
    maxBody: 4000,
  },
  {
    value: "whatsapp",
    label: "WhatsApp",
    blurb: "Click-to-chat messages: staff press a WhatsApp button and the message opens pre-typed in WhatsApp. Always on.",
    perTemplateSwitch: false,
    masterSwitch: false,
    hasSubject: false,
    hasProviderId: false,
    maxBody: 1000,
  },
  {
    value: "whatsapp_api",
    label: "WhatsApp API",
    blurb: "Sent automatically through a WhatsApp Business API provider when the event happens.",
    perTemplateSwitch: true,
    masterSwitch: true,
    hasSubject: false,
    hasProviderId: true,
    maxBody: 1000,
  },
  {
    value: "sms",
    label: "SMS",
    blurb: "Sent automatically as a text message when the event happens.",
    perTemplateSwitch: true,
    masterSwitch: true,
    hasSubject: false,
    hasProviderId: true,
    maxBody: 480,
  },
];

export function channelDef(value: string): ChannelDef | undefined {
  return CHANNELS.find((c) => c.value === value);
}

export type TemplateDef = {
  /** The event key, or a hand-sent template's own key (e.g. "open_shift"). */
  key: string;
  channel: Channel;
  group: EventGroup | "Hand-sent";
  label: string;
  /** What it is for and exactly which change triggers it. */
  trigger: string;
  /** Who it goes to by default, in words. */
  recipients: string;
  placeholders: string[];
  subject: string | null;
  body: string;
};

const AUDIENCE_WORDS: Record<string, string> = {
  doctor: "the doctor concerned",
  approvers: "approvers",
  branch_manager: "the branch manager",
  admins: "super admins",
};

function recipientsOf(def: EventDef): string {
  const words = def.audiences.map((a) => AUDIENCE_WORDS[a] ?? a);
  return words.length ? words.join(", ").replace(/^./, (c) => c.toUpperCase()) : "Nobody";
}

/** The email body with its greeting kept and its line breaks intact, signed off with the clinic's name. */
function chatBody(def: EventDef): string {
  return `${def.email.body.trim()}\n\n{{entity_name}}`;
}

/** A short text message: the push title and body, then the clinic's name. Fits one or two SMS segments. */
function smsBody(def: EventDef): string {
  return `${def.push.title}. ${def.push.body} - {{entity_name}}`;
}

function eventTemplate(def: EventDef, channel: Channel): TemplateDef {
  const base = {
    key: def.key,
    channel,
    group: def.group,
    label: def.label,
    trigger: def.when,
    recipients: recipientsOf(def),
    placeholders: [...COMMON_PLACEHOLDERS, ...def.placeholders],
  };
  switch (channel) {
    case "email":
      return { ...base, subject: def.email.subject, body: def.email.body };
    case "sms":
      return { ...base, subject: null, body: smsBody(def) };
    default:
      return { ...base, subject: null, body: chatBody(def) };
  }
}

const openShift = TEMPLATE_DEFS[0];

/** The open-shift WhatsApp message (sent by hand from an open shift's page), kept under its original key. */
export const OPEN_SHIFT_TEMPLATE: TemplateDef = {
  key: openShift.key,
  channel: "whatsapp",
  group: "Hand-sent",
  label: openShift.label,
  trigger: "Sent by hand: the WhatsApp button next to each doctor on an open shift's page.",
  recipients: "The doctor you press the button for",
  placeholders: openShift.placeholders,
  subject: null,
  body: openShift.default,
};

export function templatesFor(channel: Channel): TemplateDef[] {
  const events = EVENT_DEFS.map((d) => eventTemplate(d, channel));
  return channel === "whatsapp" ? [OPEN_SHIFT_TEMPLATE, ...events] : events;
}

export function templateDef(channel: Channel, key: string): TemplateDef | undefined {
  return templatesFor(channel).find((t) => t.key === key);
}

export const TEMPLATE_GROUPS: TemplateDef["group"][] = ["Hand-sent", "Schedule", "Leave", "Time corrections", "Shift swaps", "Open shifts", "Feedback"];

/** Plain-English meaning of each placeholder, for the picker. */
export const PLACEHOLDER_LABELS: Record<string, string> = {
  recipient_name: "Recipient's first name",
  doctor_name: "Doctor's name",
  branch_name: "Branch",
  brand_name: "Product name (ShiftDesk)",
  entity_name: "Your organisation's name",
  shift: "Shift (date and time)",
  leave_type: "Leave type",
  date_range: "Leave dates",
  days: "Number of days",
  reason: "Reason given",
  decision_note: "Approver's note",
  date: "Date",
  submitted_in: "Corrected check-in time",
  submitted_out: "Corrected check-out time",
  requester_name: "Doctor who asked for the swap",
  counterparty_name: "Doctor asked to swap",
  note: "Note added",
  category: "Complaint category",
  weekday: "Day of the week",
  shift_name: "Shift name (Morning / Evening)",
  start_time: "Shift start time",
  end_time: "Shift end time",
  pay_rate: "Pay rate per hour",
  total_hours: "Total hours",
  pay_type: "Pay-type note",
};

/** Sample values the Preview fills in, so a template can be read as a doctor would see it. */
export const SAMPLE_VALUES: Record<string, string> = {
  recipient_name: "Anjali",
  doctor_name: "Dr. Anjali Menon",
  branch_name: "Mylapure",
  brand_name: "ShiftDesk",
  entity_name: "Al Shifa MediCare Centre",
  shift: "Mon 15/12/2026, 09:00 to 15:00",
  leave_type: "Casual leave",
  date_range: "15/12/2026 to 16/12/2026",
  days: "2",
  reason: "Family function",
  decision_note: "Note: Approved, please hand over your patients to Dr. Rahul.",
  date: "15/12/2026",
  submitted_in: "09:05",
  submitted_out: "15:10",
  requester_name: "Dr. Anjali Menon",
  counterparty_name: "Dr. Rahul Nair",
  note: "Note: Can you cover this for me?",
  category: "Waiting time",
  weekday: "Monday",
  shift_name: "Morning",
  start_time: "09:00",
  end_time: "15:00",
  pay_rate: "₹600",
  total_hours: "6",
  pay_type: "Immediately after shift ends.",
};

export function renderSample(text: string, entityName?: string): string {
  return renderTemplate(text, entityName ? { ...SAMPLE_VALUES, entity_name: entityName } : SAMPLE_VALUES);
}

/** Placeholders used in a text that the template doesn't offer: they would go out as literal {{…}}. */
export function unknownPlaceholders(text: string, allowed: string[]): string[] {
  const found = [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);
  return [...new Set(found.filter((p) => !allowed.includes(p)))];
}
