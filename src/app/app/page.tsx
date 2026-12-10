import type { Metadata } from "next";
import { ArrowLeftRight, CalendarOff, ClipboardPen, Megaphone } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { clock as clockAt } from "@/components/regularisation/status";
import { LateArrivals, type LateArrivalRow } from "@/components/dashboard/late-arrivals";
import { ElapsedSince } from "@/components/dashboard/elapsed-time";
import { LiveClock } from "@/components/dashboard/live-clock";
import { QuickFeedbackButton } from "@/components/dashboard/quick-feedback-button";
import { NotificationsTile } from "@/components/dashboard/notifications-tile";
import { WhosWorking, type BoardRow } from "@/components/dashboard/whos-working";
import { MissedShiftPrompt } from "@/components/timesheets/missed-prompt";
import { SelfClock } from "@/components/timesheets/self-clock";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { can, canSelf, getCurrentUser } from "@/lib/auth/session";
import { addDays, formatDay, formatDayWithWeekday, formatInstantDate, formatTime, shiftHasEnded, todayIn, wallTime } from "@/lib/dates";
import { CATEGORIES, doctorBranchOptions } from "@/lib/feedback/data";
import { upcomingApprovedLeave } from "@/lib/leave/data";
import { doctorDays, scheduleDoctors, type DayRow } from "@/lib/me/data";
import { recentNotifications } from "@/lib/notifications/data";
import { getCheckinOverdueHours } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { formatDurationWorked } from "@/lib/duration";
import { getDay, staleOpenShifts, startedPastGrace, todayLeaveDoctors } from "@/lib/timesheets/data";
import { cn } from "@/lib/utils";

/**
 * Session-dependent: this route reads the auth cookie, so it cannot be
 * prerendered. Everything it renders is specific to the signed-in user.
 */
export const instant = false;

export const metadata: Metadata = { title: "Dashboard" };

const DAY_LABEL: Record<DayRow["dayType"], string> = {
  working: "",
  weekly_off: "Weekly off",
  off_day: "Off day",
  leave: "On leave",
};

export default async function DashboardPage({ searchParams }: PageProps<"/app">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const params = await searchParams;
  const supabase = await createClient();
  const tz = user.entity.timezone;
  const today = todayIn(tz);
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const head = { count: "exact" as const, head: true };

  // Dedicated permission, not doctors.view — a role can see the doctor list
  // without being allowed to look through any one doctor's own dashboard.
  // When held, staff may preview any one doctor's own panels below — their
  // shift today, upcoming roster and recent check-ins, the same view that
  // doctor's own login lands on. Never their clock-in control, which stays
  // the doctor's own login to press.
  const canPreview = can(user, "dashboard.preview_doctor");
  const previewDoctors = canPreview ? await scheduleDoctors() : [];
  const canLogFeedback = can(user, "feedback.create");
  const feedbackTargets = canLogFeedback ? await doctorBranchOptions() : [];
  const previewDoctorId =
    canPreview && typeof params.doctor === "string" && previewDoctors.some((d) => d.id === params.doctor)
      ? params.doctor
      : null;
  const meDoctorId = previewDoctorId ?? user.doctorId;
  const isOwnDoctor = meDoctorId !== null && meDoctorId === user.doctorId;
  const previewing = previewDoctorId !== null && !isOwnDoctor;
  const previewName = previewing ? previewDoctors.find((d) => d.id === previewDoctorId)?.name ?? "Doctor" : null;
  const poss = previewing ? `${previewName}’s` : "My";

  // What this login is allowed to see decides which panels are worth the
  // query: a doctor (or a preview of one) gets their own clock and schedule,
  // whoever can see attendance gets the branch board, and each approval row
  // needs its own permission (mirrors who could act on it in its own module).
  const showClock = canSelf(user, "self.clock") && meDoctorId !== null;
  const showBoard = can(user, "timesheets.view");
  const showSwaps = can(user, "requests.view");
  const showLeave = can(user, "leave.view") || can(user, "leave.approve");
  const showReg = user.isApprover || can(user, "timesheets.view");

  // Started before the panel queries so it runs alongside them.
  const notificationsPromise = recentNotifications();

  const [
    pendingLeave,
    pendingReg,
    pendingSwaps,
    claimedOffers,
    doctorMeta,
    todayBoard,
    todayLeave,
    upcomingLeave,
    myToday,
    myUpcoming,
    myRecent,
    myPendingLeave,
    myPendingReg,
    overdueHours,
  ] = await Promise.all([
    showLeave ? count(supabase.from("leave_requests").select("id", head).eq("status", "pending")) : Promise.resolve(0),
    showReg ? count(supabase.from("regularisation_requests").select("id", head).eq("status", "pending")) : Promise.resolve(0),
    showSwaps
      ? count(supabase.from("shift_swap_requests").select("id", head).in("status", ["pending_counterparty", "pending_approver"]))
      : Promise.resolve(0),
    showSwaps ? count(supabase.from("shift_offers").select("id", head).eq("status", "claimed")) : Promise.resolve(0),
    showClock ? supabase.from("doctors").select("checkin_mode").eq("id", meDoctorId as string).maybeSingle() : Promise.resolve({ data: null }),
    showBoard ? getDay(today, null) : Promise.resolve([]),
    showBoard ? todayLeaveDoctors(today) : Promise.resolve([]),
    showLeave ? upcomingApprovedLeave(today, addDays(today, 6)) : Promise.resolve([]),
    showClock ? doctorDays(meDoctorId as string, today, today) : Promise.resolve([]),
    meDoctorId ? doctorDays(meDoctorId, today, addDays(today, 6)) : Promise.resolve([]),
    meDoctorId ? doctorDays(meDoctorId, addDays(today, -7), today) : Promise.resolve([]),
    // This doctor's own outstanding requests, not the entity-wide "awaiting
    // my approval" counts above — distinct even for an approver who is also
    // a doctor, so the two never share a query.
    meDoctorId ? count(supabase.from("leave_requests").select("id", head).eq("doctor_id", meDoctorId).eq("status", "pending")) : Promise.resolve(0),
    meDoctorId
      ? count(supabase.from("regularisation_requests").select("id", head).eq("doctor_id", meDoctorId).eq("status", "pending"))
      : Promise.resolve(0),
    showClock || showBoard ? getCheckinOverdueHours(user.entity.id) : Promise.resolve(18),
  ]);

  // Shifts still checked in past the org's "forgot to check out" limit, from
  // any day, shown at the top of Who's Working (Demo audit B-04).
  const staleOpen = showBoard ? await staleOpenShifts(overdueHours) : [];

  // ---- Shift-type filter for the Upcoming panel: no column for it, so it's
  // derived from the scheduled start time (before 14:00 is Morning).
  const shiftFilter = params.shift === "morning" || params.shift === "evening" ? params.shift : null;
  const shiftOf = (start: string | null) => (start && start < "14:00" ? "morning" : "evening");

  // ---- Time Clock: the doctor's own shift today, with their check-in
  // control. No shift today means no check-in control at all — just a calm
  // "free day" message rather than the bland "No shift scheduled" text that
  // used to sit there. A shift today gets the navy card Ibrahim asked for,
  // a 12-hour ticking clock that becomes a ticking "time since check-in"
  // once they're in, and a completed shift shows the total worked instead.
  let timeClockPanel: React.ReactNode = null;
  if (showClock) {
    // A doctor can be checked into only one shift at a time (selfClockAction
    // refuses a new check-in otherwise), so an earlier day still open always
    // takes priority over today's own shift here — there is nothing to show
    // for today until that one is resolved.
    const openPrior = isOwnDoctor
      ? [...myRecent].reverse().find((r) => r.date < today && r.attendance?.actualIn && !r.attendance.actualOut)
      : undefined;
    const d = openPrior ?? myToday[0] ?? null;
    const a = d?.attendance ?? null;
    const isWorking = d?.dayType === "working";
    const done2 = Boolean(a?.actualIn && a?.actualOut);
    const title = openPrior
      ? "Still checked in"
      : previewing
        ? `${previewName}’s Time Clock`
        : "Time Clock";

    timeClockPanel = !isWorking ? (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-2 py-6 text-center">
          <p className="text-lg font-medium text-[var(--success-ink)]">
            {d?.dayType === "leave" ? "On leave today." : "Today’s a free day. Take some rest! 🌿"}
          </p>
          {isOwnDoctor ? (
            <Link href="/app/time-clock" className="text-sm font-medium text-primary hover:underline">
              Open Time Clock
            </Link>
          ) : null}
        </CardContent>
      </Card>
    ) : (
      <Card className="border-transparent bg-primary text-primary-foreground">
        <CardHeader>
          <CardTitle className="text-primary-foreground">{title}</CardTitle>
          <CardDescription className="text-primary-foreground/80">
            {openPrior ? `${formatDay(d!.date)} · ` : ""}
            {formatTime(d!.start)} – {formatTime(d!.end)}
            {d!.branchName ? ` · ${d!.branchName}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4 text-center">
          {openPrior ? (
            <p className="text-sm text-primary-foreground/80">
              You never checked out of this shift. Check out below, or regularise it, before today&apos;s shift opens up here.
            </p>
          ) : null}
          {done2 ? (
            <>
              <div className="font-mono text-4xl font-semibold tabular-nums tracking-tight">
                {formatDurationWorked(a!.actualIn!, a!.actualOut!)}
              </div>
              <Badge tone="positive">Shift complete</Badge>
            </>
          ) : a?.actualIn ? (
            <>
              <p className="text-xs uppercase tracking-wide text-primary-foreground/70">Time since check-in</p>
              <ElapsedSince sinceIso={a.actualIn} />
            </>
          ) : (
            <LiveClock timeZone={tz} hour12 />
          )}

          {done2 ? null : !a?.actualIn && d?.start && d.end && shiftHasEnded(d.date, d.start, d.end, tz) ? (
            <MissedShiftPrompt shiftId={d.shiftId} pending={d.pendingRegularisation} tone="light" />
          ) : isOwnDoctor && doctorMeta.data?.checkin_mode === "self" ? (
            <SelfClock shiftId={d!.shiftId} checkedIn={Boolean(a?.actualIn)} actualInAt={a?.actualIn ?? null} overdueHours={overdueHours} tone="light" />
          ) : a?.actualIn ? (
            <Badge tone="warning">Checked in</Badge>
          ) : doctorMeta.data?.checkin_mode === "self" ? (
            <p className="text-sm text-primary-foreground/80">Not checked in yet.</p>
          ) : (
            <p className="text-sm text-primary-foreground/80">Check in at the branch counter.</p>
          )}

          {a?.actualIn ? (
            <p className="text-xs text-primary-foreground/70">
              In at {clockAt(a.actualIn, tz)}
              {a.actualOut ? ` · out at ${clockAt(a.actualOut, tz)}` : ""}
            </p>
          ) : null}

          {isOwnDoctor ? (
            <Link href="/app/time-clock" className="text-sm font-medium text-primary-foreground underline underline-offset-2 hover:text-white">
              Open Time Clock
            </Link>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  // ---- Notifications: what changed lately, not what is waiting (that is
  // Pending Approvals' job). RLS scopes it to what this login may read.
  const notifications = await notificationsPromise;

  // ---- Pending Approvals: one row per request type this login can act on.
  const approvalRows = [
    showSwaps && { label: "Swap requests", count: pendingSwaps, href: "/app/requests?view=swaps", icon: ArrowLeftRight },
    showSwaps && { label: "Open shift claims", count: claimedOffers, href: "/app/requests?view=offers", icon: Megaphone },
    showLeave && { label: "Leave requests", count: pendingLeave, href: "/app/leave", icon: CalendarOff },
    showReg && { label: "Regularisations", count: pendingReg, href: "/app/regularisation", icon: ClipboardPen },
  ].filter((r): r is { label: string; count: number; href: string; icon: typeof ArrowLeftRight } => Boolean(r));

  const approvalsPanel = approvalRows.length ? (
    <Card>
      <CardHeader>
        <CardTitle>Pending Approvals</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {approvalRows.map((r) => (
          <Link key={r.label} href={r.href} className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-muted/60">
            <span className="flex items-center gap-2 text-muted-foreground">
              <r.icon className="size-4 shrink-0" />
              {r.label}
            </span>
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                r.count > 0 ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground",
              )}
            >
              {r.count}
            </span>
          </Link>
        ))}
      </CardContent>
    </Card>
  ) : null;

  // ---- My Requests: this doctor's own outstanding leave/regularisation
  // submissions, distinct from the approval queue above.
  const myRequestRows = meDoctorId
    ? [
        { label: "Leave requests", count: myPendingLeave, href: "/app/leave", icon: CalendarOff },
        { label: "Regularisations", count: myPendingReg, href: "/app/regularisation", icon: ClipboardPen },
      ]
    : [];

  const myRequestsPanel = myRequestRows.length ? (
    <Card>
      <CardHeader>
        <CardTitle>{poss} Requests</CardTitle>
        <CardDescription>Awaiting a decision</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {myRequestRows.map((r) =>
          isOwnDoctor ? (
            <Link key={r.label} href={r.href} className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-muted/60">
              <span className="flex items-center gap-2 text-muted-foreground">
                <r.icon className="size-4 shrink-0" />
                {r.label}
              </span>
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                  r.count > 0 ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground",
                )}
              >
                {r.count}
              </span>
            </Link>
          ) : (
            <div key={r.label} className="flex items-center justify-between gap-3 rounded-md px-2 py-2 text-sm">
              <span className="flex items-center gap-2 text-muted-foreground">
                <r.icon className="size-4 shrink-0" />
                {r.label}
              </span>
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                  r.count > 0 ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground",
                )}
              >
                {r.count}
              </span>
            </div>
          ),
        )}
      </CardContent>
    </Card>
  ) : null;

  // ---- Who's Working / No Show: today's branch board, from the same rows the Timesheets page uses.
  let boardPanel: React.ReactNode = null;
  if (showBoard) {
    const toBoardRow = (r: (typeof todayBoard)[number]): BoardRow => ({
      shiftId: r.shiftId,
      doctorName: r.doctorName,
      branchName: r.branchName,
      start: formatTime(r.start),
      end: formatTime(r.end),
      clockedInAt: r.record?.actualIn ? clockAt(r.record.actualIn, tz) : null,
      overdue: false,
    });
    const stale: BoardRow[] = staleOpen.map((a) => ({
      shiftId: a.shiftId,
      doctorName: a.doctorName,
      branchName: a.branchName,
      start: formatTime(a.start),
      end: formatTime(a.end),
      clockedInAt: `${formatInstantDate(a.actualIn, tz)}, ${clockAt(a.actualIn, tz)}`,
      overdue: true,
    }));
    const staleIds = new Set(stale.map((r) => r.shiftId));
    const working = [
      ...stale,
      ...todayBoard.filter((r) => r.record?.actualIn && !r.record?.actualOut && !staleIds.has(r.shiftId)).map(toBoardRow),
    ];
    // A no-show is a shift whose start plus the 20-minute grace band has
    // passed with no check-in. Later shifts today are not no-shows yet
    // (Demo audit B-07: a 14:30 shift was counted at 08:18), and a shift
    // covered by approved leave never is.
    const noShow = todayBoard
      .filter((r) => !r.record?.actualIn && r.record?.status !== "on_leave")
      .filter((r) => startedPastGrace(r.date, r.start, tz))
      .map(toBoardRow);
    boardPanel = (
      <Card>
        <CardHeader>
          <CardTitle>Who&apos;s Working</CardTitle>
          <CardDescription>{formatDay(today)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <WhosWorking working={working} noShow={noShow} canClockOut={can(user, "timesheets.manage")} returnTo="/app" />
          <Link href="/app/timesheets" className="text-sm font-medium text-primary hover:underline">
            View full timesheet
          </Link>
        </CardContent>
      </Card>
    );
  }

  // ---- Today's Shifts: every doctor on the roster today, working, no-show or on leave.
  let todaysShiftsPanel: React.ReactNode = null;
  let lateArrivalsPanel: React.ReactNode = null;
  if (showBoard) {
    type TodayStatus = "working" | "no_show" | "on_leave";
    const STATUS_BADGE: Record<TodayStatus, { label: string; tone: "positive" | "danger" | "neutral" }> = {
      working: { label: "Working", tone: "positive" },
      no_show: { label: "No-show", tone: "danger" },
      on_leave: { label: "On leave", tone: "neutral" },
    };
    const todaysRows = [
      ...todayBoard.map((r) => ({
        key: r.shiftId,
        doctorName: r.doctorName,
        time: `${formatTime(r.start)} – ${formatTime(r.end)}`,
        status: (r.record?.actualIn ? "working" : "no_show") as TodayStatus,
      })),
      ...todayLeave.map((r) => ({
        key: r.shiftId,
        doctorName: r.doctorName,
        time: null,
        status: "on_leave" as TodayStatus,
      })),
    ].sort((a, b) => a.doctorName.localeCompare(b.doctorName));

    todaysShiftsPanel = (
      <Card>
        <CardHeader>
          <CardTitle>Today&apos;s Shifts</CardTitle>
          <CardDescription>{formatDay(today)}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {todaysRows.length ? (
            <ul className="flex flex-col gap-2">
              {todaysRows.map((r) => (
                <li key={r.key} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                  <span className="font-medium">{r.doctorName}</span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {r.time ? <span className="text-xs">{r.time}</span> : null}
                    <Badge tone={STATUS_BADGE[r.status].tone}>{STATUS_BADGE[r.status].label}</Badge>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No shifts today" description="Nothing is rostered for today yet." />
          )}
          <Link href="/app/timesheets" className="text-sm font-medium text-primary hover:underline">
            View full timesheet
          </Link>
        </CardContent>
      </Card>
    );

    // ---- Late Arrivals: today's check-ins past their scheduled start, waived ones muted.
    const lateRows: LateArrivalRow[] = todayBoard
      .filter((r) => r.record?.actualIn && (r.record.lateMinutes ?? 0) > 0)
      .map((r) => ({
        shiftId: r.shiftId,
        doctorName: r.doctorName,
        scheduled: formatTime(r.start),
        actual: wallTime(r.record!.actualIn, tz),
        lateMinutes: r.record!.lateMinutes ?? 0,
        waived: r.record!.lateTreatment === "waived",
      }))
      .sort((a, b) => b.lateMinutes - a.lateMinutes);
    lateArrivalsPanel = <LateArrivals rows={lateRows} />;
  }

  // ---- Upcoming Approved Leaves: next 7 days, across every doctor.
  let upcomingLeavePanel: React.ReactNode = null;
  if (showLeave) {
    const dateRange = (dates: string[]) =>
      dates.length > 1 ? `${formatDay(dates[0])} – ${formatDay(dates[dates.length - 1])}` : formatDay(dates[0]);
    upcomingLeavePanel = (
      <Card>
        <CardHeader>
          <CardTitle>Upcoming Approved Leaves</CardTitle>
          <CardDescription>Next 7 days</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {upcomingLeave.length ? (
            <ul className="flex flex-col gap-2">
              {upcomingLeave.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                  <span className="font-medium">{l.doctorName}</span>
                  <span className="text-right text-xs text-muted-foreground">
                    {dateRange(l.dates)} · {l.typeName}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No upcoming leave" description="Approved leave for the next 7 days appears here." />
          )}
          <Link href="/app/leave" className="text-sm font-medium text-primary hover:underline">
            View leave requests
          </Link>
        </CardContent>
      </Card>
    );
  }

  const topPanels = [
    timeClockPanel,
    myRequestsPanel,
    approvalsPanel,
    boardPanel,
    todaysShiftsPanel,
    lateArrivalsPanel,
    upcomingLeavePanel,
  ].filter(Boolean);

  // ---- My/Their Upcoming Shifts and Recent Time Entries: a doctor's own
  // login, or a staff preview of one doctor's own panels (see meDoctorId above).
  let upcomingPanel: React.ReactNode = null;
  let recentPanel: React.ReactNode = null;
  if (meDoctorId) {
    const scheduleHref = previewing ? `/app/my-schedule?doctor=${meDoctorId}` : "/app/my-schedule";
    const shiftHref = (shift: "morning" | "evening" | null) => {
      const q = new URLSearchParams();
      if (previewDoctorId) q.set("doctor", previewDoctorId);
      if (shift) q.set("shift", shift);
      const s = q.toString();
      return s ? `/app?${s}` : "/app";
    };
    const upcoming = myUpcoming.filter(
      (d) => d.date >= today && (!shiftFilter || d.dayType !== "working" || shiftOf(d.start) === shiftFilter),
    );
    upcomingPanel = (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>{poss} Upcoming Shifts</CardTitle>
            <div className="flex gap-1 text-xs">
              {(["all", "morning", "evening"] as const).map((v) => (
                <Link
                  key={v}
                  href={shiftHref(v === "all" ? null : v)}
                  className={cn(
                    "rounded-full px-2 py-0.5 capitalize",
                    (shiftFilter ?? "all") === v ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {v}
                </Link>
              ))}
            </div>
          </div>
          <CardDescription>Next 7 days</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {upcoming.length ? (
            <ul className="flex flex-col gap-2">
              {upcoming.map((d) => (
                <li key={d.shiftId} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                  <span className="font-medium">{d.date === today ? "Today" : formatDayWithWeekday(d.date)}</span>
                  <span className="text-muted-foreground">
                    {d.dayType === "working"
                      ? `${formatTime(d.start)} – ${formatTime(d.end)}${d.branchName ? ` · ${d.branchName}` : ""}`
                      : DAY_LABEL[d.dayType]}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Nothing rostered" description="No published shifts in the next 7 days." />
          )}
          <Link href={scheduleHref} className="text-sm font-medium text-primary hover:underline">
            View full schedule
          </Link>
        </CardContent>
      </Card>
    );

    const recent = myRecent
      // Today's shift counts as soon as it is checked out, not the next
      // morning (Demo audit B-14).
      .filter((d) => (d.date < today || Boolean(d.attendance?.actualOut)) && d.dayType === "working" && d.attendance)
      .slice()
      .reverse()
      .slice(0, 5);
    recentPanel = (
      <Card>
        <CardHeader>
          <CardTitle>{poss} Recent Time Entries</CardTitle>
          <CardDescription>Last 7 days</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {recent.length ? (
            <ul className="flex flex-col gap-2">
              {recent.map((d) => (
                <li key={d.shiftId} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                  <span className="font-medium">{formatDay(d.date)}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {d.attendance?.actualIn ? clockAt(d.attendance.actualIn, tz) : "—"} – {d.attendance?.actualOut ? clockAt(d.attendance.actualOut, tz) : "—"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="No recent entries" description="Check-ins from the last 7 days appear here." />
          )}
          <Link href={`${scheduleHref}#check-in-history`} className="text-sm font-medium text-primary hover:underline">
            View check-in history
          </Link>
        </CardContent>
      </Card>
    );
  }

  // ---- Greeting: a doctor's own login (never a staff preview) gets a
  // personal "Hello, Dr. X" instead of the generic entity-name header, since
  // this page is the first thing they see after signing in.
  const greeting = (() => {
    const hour = Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date()),
    );
    const timeOfDay = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    // Names are often stored with the title already ("Dr Test Doctor1"),
    // which gave "Dr. Dr" (Demo audit 2.20). Strip it before adding ours.
    const bare = user.fullName.trim().replace(/^dr\.?\s+/i, "");
    const firstName = bare.split(/\s+/)[0] || bare;
    return `${timeOfDay}, Dr. ${firstName}`;
  })();

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            {isOwnDoctor ? greeting : user.entity.name}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isOwnDoctor ? user.entity.name : `Signed in as ${user.fullName}`} · {formatDay(today)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canLogFeedback ? <QuickFeedbackButton targets={feedbackTargets} categories={CATEGORIES} /> : null}
          {canPreview && previewDoctors.length > 0 ? (
            <form method="get" className="flex items-center gap-2">
              <label htmlFor="dashboard-doctor" className="sr-only">
                Preview a doctor&apos;s dashboard
              </label>
              <Select id="dashboard-doctor" name="doctor" defaultValue={previewDoctorId ?? ""} className="w-56" aria-label="Preview a doctor's dashboard">
                <option value="">— Preview a doctor —</option>
                {previewDoctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
              <Button type="submit" variant="outline">
                Show
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      {previewing ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          Previewing {previewName}’s dashboard. Nothing here can be clocked in or out on their behalf.
        </p>
      ) : null}

      <NotificationsTile items={notifications} timeZone={tz} />
      {topPanels.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{topPanels}</div> : null}
      {upcomingPanel || recentPanel ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {upcomingPanel}
          {recentPanel}
        </div>
      ) : null}
      {!topPanels.length && !upcomingPanel && !recentPanel ? (
        <EmptyState title="Nothing to show" description="Pick a doctor above to preview their dashboard." />
      ) : null}
    </div>
  );
}
