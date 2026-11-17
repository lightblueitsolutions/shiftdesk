/**
 * The public site's product catalogue: every module and feature named here is
 * one that ships in the app today. The mega-menu, the feature pages and the
 * pricing comparison all read from this one list, so a feature can't be
 * advertised in one place and missing from another.
 */

export type PlanTier = "desk" | "ward" | "campus" | "enterprise";

export type Feature = {
  slug: string;
  name: string;
  /** One line for the menu and cards. */
  summary: string;
  /** How it works, step by step, as a person at the clinic would do it. */
  steps: string[];
  /** The lowest plan that includes it. */
  plan: PlanTier;
};

export type Module = {
  slug: string;
  name: string;
  icon: "doctors" | "schedule" | "requests" | "timesheets" | "leave" | "wage" | "reports" | "admin";
  tagline: string;
  description: string;
  features: Feature[];
};

export const MODULES: Module[] = [
  {
    slug: "doctors",
    name: "Doctors",
    icon: "doctors",
    tagline: "One directory for every doctor, every branch",
    description:
      "Permanent and on-call doctors in one place, each with a home branch, per-branch rates and their own login.",
    features: [
      {
        slug: "doctor-categories",
        name: "Permanent and On-Call doctors",
        summary: "Two categories with their own rules for rostering, swaps and pay.",
        steps: [
          "Add a doctor and choose Permanent or On-Call.",
          "Permanent doctors get a mandatory home branch and a weekly template.",
          "On-Call doctors join the on-call pool and mark the days they are available.",
        ],
        plan: "desk",
      },
      {
        slug: "branch-rates",
        name: "Per-branch hourly rates",
        summary: "The same doctor can earn a different rate at each branch.",
        steps: [
          "Open the doctor and add each branch they work at.",
          "Set an hourly rate for that branch.",
          "Fees are always calculated with the rate of the branch the shift was at.",
        ],
        plan: "desk",
      },
      {
        slug: "doctor-logins",
        name: "Doctor logins",
        summary: "Each doctor signs in with a username and sees only their own data.",
        steps: [
          "Create the login from the doctor's page; ShiftDesk issues a username.",
          "The doctor changes the password on first sign-in.",
          "They see their own schedule, check-ins, leave and payslips, nothing else.",
        ],
        plan: "desk",
      },
      {
        slug: "complaints-reviews",
        name: "Complaints and reviews",
        summary: "Log patient feedback against a doctor, shared only when you decide.",
        steps: [
          "Reception logs a complaint or review from the dashboard in one click.",
          "It stays hidden from the doctor by default.",
          "A manager can choose to show one item to the doctor; who logged it is never revealed.",
        ],
        plan: "campus",
      },
    ],
  },
  {
    slug: "schedule",
    name: "Schedule",
    icon: "schedule",
    tagline: "A month of rosters, built from templates in minutes",
    description:
      "Weekly templates generate the roster, a month calendar shows who is on duty, and a square image shares the day on WhatsApp.",
    features: [
      {
        slug: "templates",
        name: "Recurring shift templates",
        summary: "Weekly, alternate-week, fixed monthly dates or rotating patterns.",
        steps: [
          "Pick a doctor and choose the pattern: weekly, bi-weekly, monthly dates or rotating.",
          "Set the days, start and end times and branch.",
          "ShiftDesk generates the shifts for the month; edit any single day as an override.",
        ],
        plan: "desk",
      },
      {
        slug: "month-calendar",
        name: "Month calendar",
        summary: "Hover a date for who is on duty, click it for the full roster.",
        steps: [
          "Open Schedule to see the whole month for the selected branch.",
          "Hover any date to see that day's doctors and timings.",
          "Click it to open the roster panel below the calendar and edit in place.",
        ],
        plan: "desk",
      },
      {
        slug: "draft-publish",
        name: "Draft and publish",
        summary: "Build the roster privately, then publish it to doctors in one step.",
        steps: [
          "New shifts start as drafts that doctors cannot see.",
          "Review the month and publish when it is final.",
          "Doctors see published shifts in My Schedule straight away.",
        ],
        plan: "desk",
      },
      {
        slug: "roster-image",
        name: "Day roster as a square image",
        summary: "One tap creates a 1080 × 1080 image of the day's roster to share.",
        steps: [
          "Open a day in the calendar and press Share.",
          "ShiftDesk draws the branch's roster for that day as a square image.",
          "Send it to the staff WhatsApp group from your phone's share sheet, or download it.",
        ],
        plan: "desk",
      },
      {
        slug: "on-call-availability",
        name: "On-call availability",
        summary: "On-call doctors mark morning, evening or both for each day.",
        steps: [
          "On-call doctors mark the days and sessions they can cover.",
          "When a gap appears, the scheduler sees who is available that day.",
          "Assign the shift directly from the availability list.",
        ],
        plan: "ward",
      },
      {
        slug: "roster-pdf",
        name: "Roster PDF",
        summary: "Download the month's roster as a printable PDF.",
        steps: [
          "Choose the branch and month.",
          "Press Download PDF.",
          "Print it for the notice board or send it to the branch.",
        ],
        plan: "desk",
      },
    ],
  },
  {
    slug: "shift-requests",
    name: "Swaps & Open Shifts",
    icon: "requests",
    tagline: "Doctors sort out cover themselves, with your sign-off",
    description:
      "Shift swaps between doctors and open shifts anyone eligible can claim, each with the approval steps you choose.",
    features: [
      {
        slug: "shift-swaps",
        name: "Shift swaps",
        summary: "Doctor A asks Doctor B to swap; B accepts; a manager approves.",
        steps: [
          "Doctor A picks their shift and the colleague to swap with.",
          "Doctor B accepts or declines from their own login.",
          "If your clinic requires it, a manager approves; the roster updates itself.",
          "Unanswered swaps expire after 48 hours or an hour before the shift.",
        ],
        plan: "ward",
      },
      {
        slug: "approval-toggles",
        name: "Choose your approval steps",
        summary: "Require the colleague, the manager, both or neither.",
        steps: [
          "In Settings, switch colleague approval and manager approval on or off.",
          "Steps you switch off are skipped automatically.",
          "With both off, doctors swap between themselves and everyone is notified.",
        ],
        plan: "ward",
      },
      {
        slug: "open-shifts",
        name: "Open shifts",
        summary: "Post a shift you cannot cover; the first eligible doctor claims it.",
        steps: [
          "A doctor or manager posts a shift as open.",
          "Eligible doctors see it and claim it; the first claim wins.",
          "A manager confirms the claim and the shift moves to the new doctor.",
        ],
        plan: "ward",
      },
    ],
  },
  {
    slug: "timesheets",
    name: "Timesheets",
    icon: "timesheets",
    tagline: "Real check-in times, from the doctor or the front desk",
    description:
      "Doctors check in on their phone at the branch, or reception logs it at the counter. Lates, round-offs and corrections are handled by rule.",
    features: [
      {
        slug: "self-check-in",
        name: "Self check-in from the phone",
        summary: "Doctors tap Check In; the location is checked against the branch.",
        steps: [
          "The doctor opens ShiftDesk on their phone and taps Check In.",
          "The phone's location is checked against the branch's check-in zone.",
          "Check-out works the same way at the end of the shift.",
        ],
        plan: "desk",
      },
      {
        slug: "counter-check-in",
        name: "Counter check-in by reception",
        summary: "For doctors who don't use a phone, the front desk logs the times.",
        steps: [
          "Set the doctor's check-in mode to Counter.",
          "Reception records check-in and check-out from Who's Working.",
          "The entry is stamped with who recorded it.",
        ],
        plan: "desk",
      },
      {
        slug: "round-off",
        name: "Round-off and late rules",
        summary: "Grace minutes, round-off bands and late waivers, applied the same way every day.",
        steps: [
          "Set grace minutes and round-off bands once in Settings.",
          "Every check-in is rounded and marked on time, within grace, or late.",
          "A manager can waive a late; waived and deducted lates show separately on the fee report.",
        ],
        plan: "desk",
      },
      {
        slug: "regularisation",
        name: "Regularisation (time corrections)",
        summary: "Missed a check-in? The doctor submits the real times for approval.",
        steps: [
          "The doctor submits the actual in and out times with a reason.",
          "One or two approvers at that branch decide, in order.",
          "Approved times replace the record and the normal round-off rules run on them.",
        ],
        plan: "ward",
      },
      {
        slug: "whos-working",
        name: "Who's Working board",
        summary: "Live view of who is in, who hasn't arrived and who is on leave.",
        steps: [
          "The dashboard lists today's rostered doctors with their status.",
          "No-shows and late arrivals stand out at a glance.",
          "Clock someone out from the board if they forgot.",
        ],
        plan: "desk",
      },
    ],
  },
  {
    slug: "leave",
    name: "Leave",
    icon: "leave",
    tagline: "Leave that updates the roster by itself",
    description:
      "Doctors apply from their phone, approvers decide, and the roster frees the days automatically.",
    features: [
      {
        slug: "apply-leave",
        name: "Apply with a reason",
        summary: "Pick dates, leave type and reason; quota is checked as you go.",
        steps: [
          "The doctor picks the dates and leave type and writes a reason.",
          "ShiftDesk warns if the request goes over the monthly quota.",
          "Over-quota requests are flagged in red for the approver.",
        ],
        plan: "desk",
      },
      {
        slug: "auto-approve",
        name: "Per-doctor auto-approve",
        summary: "Trusted doctors' leave can be approved automatically.",
        steps: [
          "Switch on auto-approve for a doctor.",
          "Their requests within quota are approved instantly.",
          "The record shows it was auto-approved, so the audit stays honest.",
        ],
        plan: "ward",
      },
      {
        slug: "branch-approvers",
        name: "Approvers per branch",
        summary: "One or two named approvers per branch, in sequence.",
        steps: [
          "In Settings › Approvals, pick the approver for each branch.",
          "Add a second approver if both must sign off.",
          "Nobody can approve their own request.",
        ],
        plan: "ward",
      },
      {
        slug: "leave-policy",
        name: "Leave policy and quotas",
        summary: "Leave types and monthly quotas set once for the organisation.",
        steps: [
          "Define leave types and the monthly quota for each.",
          "Doctors see their remaining balance when they apply.",
          "Withdrawn leave goes back to the doctor's weekly template.",
        ],
        plan: "desk",
      },
    ],
  },
  {
    slug: "wage-fee",
    name: "Wage & Fee",
    icon: "wage",
    tagline: "From hours worked to amount credited, with TDS",
    description:
      "Hourly professional fees calculated from real attendance, with overtime, adjustments, TDS and payslips doctors can see.",
    features: [
      {
        slug: "fee-calculation",
        name: "Monthly fee calculation",
        summary: "Regular hours, overtime, bonus and deductions from the month's attendance.",
        steps: [
          "At month end, open the Monthly Fee Report for the branch.",
          "Each doctor's regular and overtime minutes come straight from Timesheets.",
          "Add bonus or ad-hoc deductions; the gross updates instantly.",
        ],
        plan: "ward",
      },
      {
        slug: "tds",
        name: "TDS on professional fees",
        summary: "TDS deducted at the doctor's rate and shown on every slip.",
        steps: [
          "Set the TDS rate for each doctor.",
          "TDS is deducted from the gross professional fee.",
          "The slip shows gross, TDS and the amount credited.",
        ],
        plan: "ward",
      },
      {
        slug: "payslips",
        name: "Payslips with YTD",
        summary: "Doctors see their locked payslips with year-to-date totals.",
        steps: [
          "Lock the month once figures are final; locked months can't change.",
          "Doctors open My Payslips to see each locked month.",
          "Every slip carries year-to-date figures; print or save as PDF.",
        ],
        plan: "ward",
      },
      {
        slug: "payroll-export",
        name: "Payroll export",
        summary: "Export the month's fees for your accountant or bank upload.",
        steps: [
          "Open Payroll Export for the month.",
          "Download the sheet with every doctor's figures.",
          "Hand it to your accountant or use it for the bank transfer.",
        ],
        plan: "campus",
      },
    ],
  },
  {
    slug: "reports",
    name: "Reports",
    icon: "reports",
    tagline: "Six reports that answer the questions owners actually ask",
    description:
      "Scheduled hours, attendance, schedule against actual, time off, overtime and seventh-day checks, on demand and exportable.",
    features: [
      {
        slug: "schedule-vs-actual",
        name: "Schedule vs. actual",
        summary: "Rostered hours against worked hours, per doctor.",
        steps: ["Pick a branch and date range.", "See rostered and worked hours side by side.", "Export to share or file."],
        plan: "ward",
      },
      {
        slug: "attendance-report",
        name: "Attendance report",
        summary: "On time, late and absent days for every doctor.",
        steps: ["Choose the period.", "Review lates, waivers and absences.", "Export as a sheet."],
        plan: "ward",
      },
      {
        slug: "overtime",
        name: "Overtime and 7th consecutive day",
        summary: "Spot weekly overtime and doctors working seven days straight.",
        steps: ["Open Overtime or 7th Consecutive Day.", "See who crossed the limit and when.", "Adjust next week's roster."],
        plan: "ward",
      },
      {
        slug: "time-off",
        name: "Scheduled hours and time off",
        summary: "Hours planned per doctor and leave taken in the period.",
        steps: ["Choose the report and period.", "Compare planned hours and leave taken.", "Export when needed."],
        plan: "ward",
      },
    ],
  },
  {
    slug: "administration",
    name: "Admin & Security",
    icon: "admin",
    tagline: "Every branch separate, every change on record",
    description:
      "Branches, roles with granular permissions, an activity log of every change, and data kept apart for every organisation.",
    features: [
      {
        slug: "branches",
        name: "Multi-branch with a branch switcher",
        summary: "Switch branch from the top bar; everything follows.",
        steps: ["Add branches with a short and full name.", "Pick a branch in the top bar.", "Schedule, timesheets and reports follow that branch."],
        plan: "ward",
      },
      {
        slug: "roles-permissions",
        name: "Roles and granular permissions",
        summary: "Ready-made roles, or tick exactly what each role can see and do.",
        steps: ["Start from a template role such as HR Assistant or Approver.", "Tick or untick individual permissions.", "Assign roles to users per branch."],
        plan: "campus",
      },
      {
        slug: "activity-log",
        name: "Activity log",
        summary: "Who changed what, with old and new values, for every field.",
        steps: ["Every change is recorded automatically.", "Filter by person, module or date.", "Entries can't be edited or deleted."],
        plan: "campus",
      },
      {
        slug: "notifications",
        name: "Notifications",
        summary: "Dashboard updates, email and phone push for approvals and changes.",
        steps: ["Requests and decisions appear in the dashboard's Notifications.", "Approvers get email and push alerts.", "Doctors are told when their request is decided."],
        plan: "desk",
      },
      {
        slug: "data-isolation",
        name: "Data kept apart per organisation",
        summary: "Isolation enforced in the database, not just the app.",
        steps: ["Every record carries its organisation.", "Database rules block reading another organisation's data.", "Users only see the branches they are assigned to."],
        plan: "desk",
      },
    ],
  },
];

export const findModule = (slug: string) => MODULES.find((m) => m.slug === slug);

export type Plan = {
  tier: PlanTier;
  name: string;
  monthly: number | null;
  doctors: string;
  branches: string;
  blurb: string;
  inherits?: string;
  highlights: string[];
  cta: string;
  featured?: boolean;
};

/** Yearly billing is this fraction off the monthly price. */
export const YEARLY_DISCOUNT = 0.2;
export const EXTRA_DOCTOR_PRICE = 199;

export const PLANS: Plan[] = [
  {
    tier: "desk",
    name: "Desk",
    monthly: 1200,
    doctors: "Up to 4 doctors",
    branches: "1 branch",
    blurb: "For a single clinic getting its roster and attendance in order.",
    highlights: [
      "Doctor directory and logins",
      "Templates, month calendar, publish",
      "Self check-in and counter check-in",
      "Leave with quotas",
      "Roster image and PDF",
      "Dashboard notifications",
    ],
    cta: "Start with Desk",
  },
  {
    tier: "ward",
    name: "Ward",
    monthly: 3499,
    doctors: "Up to 15 doctors",
    branches: "Up to 3 branches",
    blurb: "For growing clinics that pay doctors by the hour.",
    inherits: "Everything in Desk, plus",
    highlights: [
      "Shift swaps and open shifts",
      "Regularisation with 2-step approvals",
      "Leave auto-approve and branch approvers",
      "Wage & Fee with TDS and payslips",
      "All six reports",
      "Branch switcher",
    ],
    cta: "Choose Ward",
    featured: true,
  },
  {
    tier: "campus",
    name: "Campus",
    monthly: 7999,
    doctors: "Up to 50 doctors",
    branches: "Up to 15 branches",
    blurb: "For hospital groups and chains with HR and accounts teams.",
    inherits: "Everything in Ward, plus",
    highlights: [
      "Payroll export",
      "Custom roles and granular permissions",
      "Complaints and reviews",
      "Field-level activity log",
      "Priority support",
    ],
    cta: "Choose Campus",
  },
  {
    tier: "enterprise",
    name: "Custom",
    monthly: null,
    doctors: "Unlimited doctors",
    branches: "Unlimited branches",
    blurb: "For large groups that need custom limits, onboarding or terms.",
    inherits: "Everything in Campus, plus",
    highlights: ["Custom doctor and branch limits", "Guided data migration", "Dedicated onboarding", "Custom billing terms"],
    cta: "Talk to sales",
  },
];

export const TIER_ORDER: PlanTier[] = ["desk", "ward", "campus", "enterprise"];

export const formatINR = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
