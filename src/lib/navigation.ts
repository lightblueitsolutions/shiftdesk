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
  /** Route segment under /app that the module's pages live in. */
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
 * The top bar's menu, as in the approved mockup: a handful of headings, each
 * opening on hover to the screens beneath it. A heading with no `children` is
 * a plain link. Rarely visited admin screens sit under the settings gear.
 *
 * Every entry names the permission that decides whether the user sees it; a
 * heading whose entries are all hidden is hidden with them.
 */
export type NavLink = { label: string; href: string; permission: string };

export type NavMenu = {
  label: string;
  href: string;
  permission: string;
  /** Path prefixes that mark this heading as the current one. */
  matches: string[];
  children?: NavLink[];
};

export const NAV_MENU: readonly NavMenu[] = [
  { label: "Dashboard", href: "/app", permission: "dashboard.view", matches: [] },
  {
    label: "Doctors",
    href: "/app/doctors",
    permission: "doctors.view",
    matches: ["/app/doctors", "/app/feedback"],
    children: [
      // Trimmed to just the three views Ibrahim asked for; "Add Doctor" is
      // dropped from here since it already has its own button on the People
      // page ("Add person" -> the doctor/category flow), not a filtered view.
      { label: "Manage doctors", href: "/app/users?type=doctor", permission: "doctors.view" },
      { label: "View full-time doctors", href: "/app/users?type=doctor&ut=permanent", permission: "doctors.view" },
      { label: "View on-call doctors", href: "/app/users?type=doctor&ut=on_call", permission: "doctors.view" },
      { label: "Complaints & Reviews", href: "/app/feedback", permission: "feedback.view" },
      { label: "My Feedback", href: "/app/feedback/mine", permission: "self.feedback" },
    ],
  },
  {
    label: "Schedule",
    href: "/app/schedule",
    permission: "schedule.view",
    matches: ["/app/schedule", "/app/requests", "/app/my-schedule", "/app/availability"],
    children: [
      // "Shift Templates" dropped: the Schedule Editor page (this heading's
      // own landing page) already has its own "Shift templates" button in
      // the toolbar, so the nav entry just pointed at the same place a
      // second way. The route itself is untouched.
      { label: "Schedule Editor", href: "/app/schedule", permission: "schedule.view" },
      { label: "My Schedule", href: "/app/my-schedule", permission: "self.schedule" },
      { label: "On-Call Availability", href: "/app/availability", permission: "schedule.view" },
      { label: "Shift Swaps", href: "/app/requests", permission: "requests.view" },
      { label: "Open Shifts", href: "/app/requests?view=offers", permission: "requests.view" },
      { label: "Raise a Swap", href: "/app/requests/swap/new", permission: "requests.manage" },
      { label: "Offer a Shift", href: "/app/requests/offer/new", permission: "requests.manage" },
    ],
  },
  {
    label: "Timesheets",
    href: "/app/timesheets",
    permission: "timesheets.view",
    matches: ["/app/timesheets", "/app/time-clock", "/app/regularisation"],
    children: [
      { label: "Attendance Log", href: "/app/timesheets", permission: "timesheets.view" },
      { label: "Time Clock", href: "/app/time-clock", permission: "self.clock" },
      { label: "Regularisation", href: "/app/regularisation", permission: "self.regularise" },
    ],
  },
  {
    label: "Leave",
    href: "/app/leave",
    permission: "self.leave",
    matches: ["/app/leave"],
    children: [
      { label: "Leave Requests", href: "/app/leave", permission: "self.leave" },
      { label: "Apply for Leave", href: "/app/leave/new", permission: "self.leave.apply" },
      { label: "Leave Policy", href: "/app/leave/policy", permission: "leave.view" },
    ],
  },
  {
    label: "Wage & Fee",
    href: "/app/wage",
    permission: "wage.view",
    matches: ["/app/wage"],
    children: [
      { label: "My Payslips", href: "/app/wage/mine", permission: "self.pay" },
      { label: "Monthly Fee Report", href: "/app/wage", permission: "wage.view" },
      { label: "Payroll Export", href: "/app/wage/payroll", permission: "wage.view" },
      { label: "YTD Summary", href: "/app/wage/ytd", permission: "wage.view" },
    ],
  },
  {
    label: "Reports",
    href: "/app/reports",
    permission: "reports.view",
    matches: ["/app/reports"],
    children: [
      { label: "Scheduled Hours", href: "/app/reports?report=scheduled-hours", permission: "reports.view" },
      { label: "Attendance", href: "/app/reports?report=attendance", permission: "reports.view" },
      { label: "Schedule vs. Actual", href: "/app/reports?report=schedule-vs-actual", permission: "reports.view" },
      { label: "Time-Off Summary", href: "/app/reports?report=leave", permission: "reports.view" },
      { label: "Overtime", href: "/app/reports?report=ot-weekly", permission: "reports.view" },
      { label: "7th Consecutive Day", href: "/app/reports?report=seventh-day", permission: "reports.view" },
    ],
  },
];

/**
 * A code that is not in the permissions catalogue, so no role can hold it: `can()` is true only
 * for the Entity Super Admin. Used for Settings, AI Assistant (LBIT v6.1 §22.7: every
 * connection and everyone's AI Activity), whose old ai_assistant.* permissions were removed so
 * that Role Master shows one AI item only.
 */
export const SUPER_ADMIN_ONLY = "super_admin.only";

/** The settings gear's menu: set up once, visited rarely. */
export const ADMIN_MENU: NavMenu = {
  label: "Settings",
  href: "/app/settings",
  permission: "settings.organisation.manage",
  matches: ["/app/settings", "/app/branches", "/app/users", "/app/activity"],
  children: [
    { label: "Organisation Settings", href: "/app/settings", permission: "settings.organisation.manage" },
    { label: "Branches", href: "/app/branches", permission: "branches.view" },
    { label: "Users", href: "/app/users", permission: "users.view" },
    { label: "Roles & Permissions", href: "/app/users/roles", permission: "roles.manage" },
    { label: "Message Templates", href: "/app/settings/templates", permission: "templates.view" },
    { label: "AI Assistant", href: "/app/settings/ai-assistant", permission: SUPER_ADMIN_ONLY },
    { label: "Activity Log", href: "/app/activity", permission: "activity_log.view" },
  ],
};

/**
 * Narrows a menu to what the user may open. A heading survives if its own
 * page or any entry under it is allowed; its link falls to the first allowed
 * entry when the heading's own page is not.
 */
export function visibleMenu(menu: NavMenu, allowed: (permission: string) => boolean): NavMenu | null {
  const children = menu.children?.filter((c) => allowed(c.permission));
  const own = allowed(menu.permission);
  if (menu.children ? !children?.length && !own : !own) return null;
  return {
    ...menu,
    href: own ? menu.href : (children?.[0]?.href ?? menu.href),
    children,
  };
}
