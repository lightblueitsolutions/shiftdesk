/**
 * The catalogue of workflow events that can send a push and/or an email, and
 * the built-in default for each: whether it is on, who receives it and what
 * it says. An entity's `notification_rules` row overrides any of these; a
 * missing row, or a null text field on one, falls back to what is here.
 *
 * Pure data with no server imports, so the Settings form can render it.
 */

export type EventKey =
  | "schedule_published"
  | "shift_removed"
  | "shift_changed"
  | "leave_awaiting_approval"
  | "leave_approved"
  | "leave_rejected"
  | "regularisation_awaiting_approval"
  | "regularisation_approved"
  | "regularisation_rejected"
  | "swap_requested"
  | "swap_awaiting_approval"
  | "swap_approved"
  | "swap_rejected"
  | "swap_expired"
  | "offer_posted"
  | "offer_claimed"
  | "offer_confirmed"
  | "offer_declined"
  | "offer_expired"
  | "feedback_shared";

/** `doctor`, `approvers`, `branch_manager`, `admins`, or `role:<role id>`. */
export type Audience = string;

export const FIXED_AUDIENCES: { code: Audience; label: string; hint: string }[] = [
  { code: "doctor", label: "The doctor concerned", hint: "The doctor(s) the request or shift is about" },
  { code: "approvers", label: "Approvers", hint: "Whoever approves this request at the doctor's branch" },
  { code: "branch_manager", label: "Branch manager", hint: "The branch's assigned manager" },
  { code: "admins", label: "Super admins", hint: "Every organisation-level super admin" },
];

export type EventGroup = "Schedule" | "Leave" | "Time corrections" | "Shift swaps" | "Open shifts" | "Feedback";

export type EventDef = {
  key: EventKey;
  group: EventGroup;
  label: string;
  /** When it fires, in one line for the Settings page. */
  when: string;
  audiences: Audience[];
  /** Event-specific placeholders, on top of the common ones. */
  placeholders: string[];
  push: { title: string; body: string };
  email: { subject: string; body: string };
};

export const COMMON_PLACEHOLDERS = ["recipient_name", "doctor_name", "branch_name", "brand_name", "entity_name"];

export const EVENT_DEFS: EventDef[] = [
  {
    key: "schedule_published",
    group: "Schedule",
    label: "Schedule published",
    when: "A week or a single shift is published to a doctor's roster.",
    audiences: ["doctor"],
    placeholders: [],
    push: { title: "Your schedule has been updated", body: "A roster change you're part of has just been published." },
    email: {
      subject: "Your {{brand_name}} schedule has been updated",
      body: "Hi {{recipient_name}},\n\nA roster change you're part of has just been published. Open My Schedule to see what's new.",
    },
  },
  {
    key: "shift_removed",
    group: "Schedule",
    label: "Shift removed",
    when: "A published shift is removed from the roster.",
    audiences: ["doctor"],
    placeholders: ["shift"],
    push: { title: "A shift was removed from your schedule", body: "{{shift}} has been removed from your roster." },
    email: {
      subject: "A shift was removed from your {{brand_name}} schedule",
      body: "Hi {{recipient_name}},\n\nThis shift has been removed from your roster: {{shift}}.\n\nIf this doesn't look right, check with your scheduler.",
    },
  },
  {
    key: "shift_changed",
    group: "Schedule",
    label: "Published shift changed",
    when: "A shift is edited (doctor, timing, branch or note) after it had already been published.",
    audiences: ["doctor"],
    placeholders: ["shift"],
    push: { title: "A shift on your schedule was changed", body: "{{shift}} was changed. Check My Schedule for the new details." },
    email: {
      subject: "A shift on your {{brand_name}} schedule was changed",
      body: "Hi {{recipient_name}},\n\nThis shift, which had already been published, was just changed: {{shift}}.\n\nOpen My Schedule for the new details.",
    },
  },
  {
    key: "leave_awaiting_approval",
    group: "Leave",
    label: "Leave waiting for approval",
    when: "A leave request is filed, or passes its first of two approvals.",
    audiences: ["approvers"],
    placeholders: ["leave_type", "date_range", "days", "reason"],
    push: { title: "Leave request to approve", body: "{{doctor_name}} applied for {{leave_type}}, {{date_range}}." },
    email: {
      subject: "Leave request from {{doctor_name}}",
      body: "Hi {{recipient_name}},\n\n{{doctor_name}} applied for {{leave_type}} ({{days}} day(s)), {{date_range}}.\nReason: {{reason}}\n\nPlease review it in {{brand_name}}.",
    },
  },
  {
    key: "leave_approved",
    group: "Leave",
    label: "Leave approved",
    when: "A leave request gets its final approval (or is auto-approved).",
    audiences: ["doctor"],
    placeholders: ["leave_type", "date_range", "days", "decision_note"],
    push: { title: "Your leave request was approved", body: "{{leave_type}}, {{date_range}}." },
    email: {
      subject: "Your leave request was approved",
      body: "Hi {{recipient_name}},\n\nYour {{leave_type}} request for {{date_range}} was approved.\n{{decision_note}}",
    },
  },
  {
    key: "leave_rejected",
    group: "Leave",
    label: "Leave rejected",
    when: "A leave request is rejected.",
    audiences: ["doctor"],
    placeholders: ["leave_type", "date_range", "days", "decision_note"],
    push: { title: "Your leave request was rejected", body: "{{leave_type}}, {{date_range}}." },
    email: {
      subject: "Your leave request was rejected",
      body: "Hi {{recipient_name}},\n\nYour {{leave_type}} request for {{date_range}} was rejected.\n{{decision_note}}",
    },
  },
  {
    key: "regularisation_awaiting_approval",
    group: "Time corrections",
    label: "Time correction waiting for approval",
    when: "A doctor submits a time correction, or it passes its first of two approvals.",
    audiences: ["approvers"],
    placeholders: ["date", "submitted_in", "submitted_out", "reason"],
    push: { title: "Time correction to approve", body: "{{doctor_name}} corrected their times for {{date}}." },
    email: {
      subject: "Time correction from {{doctor_name}}",
      body: "Hi {{recipient_name}},\n\n{{doctor_name}} submitted a time correction for {{date}}: {{submitted_in}} to {{submitted_out}}.\nReason: {{reason}}\n\nPlease review it in {{brand_name}}.",
    },
  },
  {
    key: "regularisation_approved",
    group: "Time corrections",
    label: "Time correction approved",
    when: "A time correction gets its final approval.",
    audiences: ["doctor"],
    placeholders: ["date", "submitted_in", "submitted_out", "decision_note"],
    push: { title: "Your time correction was approved", body: "For {{date}}: {{submitted_in}} to {{submitted_out}}." },
    email: {
      subject: "Your time correction was approved",
      body: "Hi {{recipient_name}},\n\nYour time correction for {{date}} ({{submitted_in}} to {{submitted_out}}) was approved.\n{{decision_note}}",
    },
  },
  {
    key: "regularisation_rejected",
    group: "Time corrections",
    label: "Time correction rejected",
    when: "A time correction is rejected.",
    audiences: ["doctor"],
    placeholders: ["date", "submitted_in", "submitted_out", "decision_note"],
    push: { title: "Your time correction was rejected", body: "For {{date}}." },
    email: {
      subject: "Your time correction was rejected",
      body: "Hi {{recipient_name}},\n\nYour time correction for {{date}} was rejected.\n{{decision_note}}",
    },
  },
  {
    key: "swap_requested",
    group: "Shift swaps",
    label: "Swap requested",
    when: "A swap is raised; goes to the doctor being asked to take the shift.",
    audiences: ["doctor"],
    placeholders: ["requester_name", "counterparty_name", "shift", "note"],
    push: { title: "Shift swap request", body: "{{requester_name}} asked to swap their {{shift}} shift with you." },
    email: {
      subject: "{{requester_name}} asked to swap a shift with you",
      body: "Hi {{recipient_name}},\n\n{{requester_name}} asked to swap their {{shift}} shift with you.\n{{note}}",
    },
  },
  {
    key: "swap_awaiting_approval",
    group: "Shift swaps",
    label: "Swap waiting for approval",
    when: "Both doctors agreed and the swap needs an approver's sign-off.",
    audiences: ["approvers"],
    placeholders: ["requester_name", "counterparty_name", "shift"],
    push: { title: "Shift swap to approve", body: "{{requester_name}} and {{counterparty_name}} want to swap the {{shift}} shift." },
    email: {
      subject: "Shift swap to approve",
      body: "Hi {{recipient_name}},\n\n{{requester_name}} and {{counterparty_name}} want to swap the {{shift}} shift. It is waiting for your approval.",
    },
  },
  {
    key: "swap_approved",
    group: "Shift swaps",
    label: "Swap approved",
    when: "A swap is finally approved; goes to both doctors.",
    audiences: ["doctor"],
    placeholders: ["requester_name", "counterparty_name", "shift"],
    push: { title: "Your shift swap was approved", body: "The {{shift}} swap is now on the roster." },
    email: {
      subject: "Your shift swap was approved",
      body: "Hi {{recipient_name}},\n\nThe swap of the {{shift}} shift between {{requester_name}} and {{counterparty_name}} was approved and is now on the roster.",
    },
  },
  {
    key: "swap_rejected",
    group: "Shift swaps",
    label: "Swap rejected",
    when: "A swap is declined by the other doctor or rejected by an approver; goes to both doctors.",
    audiences: ["doctor"],
    placeholders: ["requester_name", "counterparty_name", "shift", "reason"],
    push: { title: "Your shift swap was rejected", body: "The {{shift}} swap was not approved." },
    email: {
      subject: "Your shift swap was rejected",
      body: "Hi {{recipient_name}},\n\nThe swap of the {{shift}} shift between {{requester_name}} and {{counterparty_name}} was rejected.\n{{reason}}",
    },
  },
  {
    key: "swap_expired",
    group: "Shift swaps",
    label: "Swap auto-rejected (expired)",
    when: "A swap was not decided before it expired.",
    audiences: ["doctor"],
    placeholders: ["requester_name", "counterparty_name", "shift"],
    push: { title: "Your shift swap expired", body: "The {{shift}} swap wasn't decided in time, so it was auto-rejected." },
    email: {
      subject: "Your shift swap was auto-rejected",
      body: "Hi {{recipient_name}},\n\nThe swap of the {{shift}} shift between {{requester_name}} and {{counterparty_name}} wasn't decided before it expired, so it was auto-rejected. The roster is unchanged.",
    },
  },
  {
    key: "offer_posted",
    group: "Open shifts",
    label: "Open shift posted",
    when: "A shift is posted as an open shift; goes to the eligible doctors at that branch.",
    audiences: ["doctor"],
    placeholders: ["shift", "note"],
    push: { title: "Open shift available", body: "{{shift}} at {{branch_name}} is open. Claim first for preference." },
    email: {
      subject: "Open shift available at {{branch_name}}",
      body: "Hi {{recipient_name}},\n\nThe {{shift}} shift at {{branch_name}} is available as an open shift. The first valid claim wins.\n{{note}}",
    },
  },
  {
    key: "offer_claimed",
    group: "Open shifts",
    label: "Open shift claimed",
    when: "A doctor's claim is first in line and needs confirming.",
    audiences: ["approvers"],
    placeholders: ["shift"],
    push: { title: "Open shift claimed", body: "{{doctor_name}} claimed the {{shift}} shift. Confirm or turn it down." },
    email: {
      subject: "{{doctor_name}} claimed an open shift",
      body: "Hi {{recipient_name}},\n\n{{doctor_name}} claimed the {{shift}} shift at {{branch_name}}. Please confirm or turn it down.",
    },
  },
  {
    key: "offer_confirmed",
    group: "Open shifts",
    label: "Claim confirmed",
    when: "A doctor's claim on an open shift is confirmed.",
    audiences: ["doctor"],
    placeholders: ["shift"],
    push: { title: "Your shift claim was confirmed", body: "The {{shift}} shift is now yours." },
    email: {
      subject: "Your shift claim was confirmed",
      body: "Hi {{recipient_name}},\n\nYour claim on the {{shift}} shift at {{branch_name}} was confirmed. It is now on your roster.",
    },
  },
  {
    key: "offer_declined",
    group: "Open shifts",
    label: "Claim turned down",
    when: "A doctor's claim on an open shift is turned down.",
    audiences: ["doctor"],
    placeholders: ["shift"],
    push: { title: "Your shift claim was turned down", body: "Your claim on the {{shift}} shift was not confirmed." },
    email: {
      subject: "Your shift claim was turned down",
      body: "Hi {{recipient_name}},\n\nYour claim on the {{shift}} shift at {{branch_name}} was turned down.",
    },
  },
  {
    key: "offer_expired",
    group: "Open shifts",
    label: "Open shift auto-rejected (expired)",
    when: "An open shift reached its start with no confirmed claim; goes to anyone who claimed it.",
    audiences: ["doctor", "approvers"],
    placeholders: ["shift"],
    push: { title: "Open shift expired", body: "No claim on {{shift}} was confirmed before it started, so the offer was auto-rejected." },
    email: {
      subject: "Open shift auto-rejected: {{shift}}",
      body: "Hi {{recipient_name}},\n\nNo claim on the {{shift}} shift at {{branch_name}} was confirmed before it started, so the open-shift offer was auto-rejected.",
    },
  },
  {
    // Demo audit B-16. Never names who logged or shared it: the doctor must
    // not learn that (Ibrahim's rule, 15 Nov 2026), so no actor placeholder.
    key: "feedback_shared",
    group: "Feedback",
    label: "Feedback shared with the doctor",
    when: "A manager shows a complaint to the doctor it is about.",
    audiences: ["doctor"],
    placeholders: ["category"],
    push: { title: "New feedback for you", body: "A {{category}} complaint has been shared with you. Open My Feedback to read it." },
    email: {
      subject: "New feedback has been shared with you",
      body: "Hi {{recipient_name}},\n\nA {{category}} complaint about a visit at {{branch_name}} has been shared with you. Open {{brand_name}} to read it.",
    },
  },
];

export const EVENT_GROUPS: EventGroup[] = ["Schedule", "Leave", "Time corrections", "Shift swaps", "Open shifts", "Feedback"];

export function eventDef(key: string): EventDef | undefined {
  return EVENT_DEFS.find((e) => e.key === key);
}
