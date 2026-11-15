/**
 * The application's thirteen modules, in menu order.
 *
 * These mirror the `module` values in the `permissions` catalogue rather than
 * being a second list to keep in step with it: a module exists because there
 * are permissions governing it, and the permission named here is the one that
 * decides whether a user sees the entry at all.
 */
export type NavModule = {
  label: string;
  href: string;
  /** Route segment, for the placeholder pages. */
  segment: string;
  permission: string;
  icon: string;
};

export const NAV_MODULES: readonly NavModule[] = [
  { label: "Dashboard", href: "/app", segment: "", permission: "dashboard.view", icon: "LayoutDashboard" },
  { label: "Schedule", href: "/app/schedule", segment: "schedule", permission: "schedule.view", icon: "CalendarDays" },
  { label: "Doctors", href: "/app/doctors", segment: "doctors", permission: "doctors.view", icon: "Stethoscope" },
  { label: "Timesheets", href: "/app/timesheets", segment: "timesheets", permission: "timesheets.view", icon: "ClipboardClock" },
  { label: "Leave", href: "/app/leave", segment: "leave", permission: "leave.view", icon: "CalendarOff" },
  { label: "Shift Requests", href: "/app/requests", segment: "requests", permission: "requests.view", icon: "ArrowLeftRight" },
  { label: "Wage & Fee", href: "/app/wage", segment: "wage", permission: "wage.view", icon: "IndianRupee" },
  { label: "Reports", href: "/app/reports", segment: "reports", permission: "reports.view", icon: "ChartColumn" },
  { label: "Complaints & Reviews", href: "/app/feedback", segment: "feedback", permission: "feedback.view", icon: "MessageSquareWarning" },
  { label: "Branches", href: "/app/branches", segment: "branches", permission: "branches.view", icon: "Building2" },
  { label: "Users & Roles", href: "/app/users", segment: "users", permission: "users.view", icon: "UsersRound" },
  { label: "Activity Log", href: "/app/activity", segment: "activity", permission: "activity_log.view", icon: "ScrollText" },
] as const;

/** Kept apart from the day-to-day modules; always last in the menu. */
export const SETTINGS_MODULE: NavModule = {
  label: "Settings",
  href: "/app/settings",
  segment: "settings",
  permission: "settings.organisation.manage",
  icon: "Settings",
};

export const ALL_MODULES: readonly NavModule[] = [
  ...NAV_MODULES,
  SETTINGS_MODULE,
];


/**
 * Modules shown as tabs in the top bar. Everything else, Settings included,
 * goes under "More": these are the screens used every day, the rest are
 * set up once and visited rarely.
 */
export const PRIMARY_SEGMENTS: ReadonlySet<string> = new Set([
  "",
  "schedule",
  "doctors",
  "timesheets",
  "leave",
  "requests",
  "wage",
  "reports",
]);
