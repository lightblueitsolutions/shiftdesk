import type { Metadata } from "next";
import { ArrowLeftRight, CalendarOff, Check, ClipboardPen, Megaphone } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { clock as clockAt } from "@/components/regularisation/status";
import { LiveClock } from "@/components/dashboard/live-clock";
import { WhosWorking, type BoardRow } from "@/components/dashboard/whos-working";
import { SelfClock } from "@/components/timesheets/self-clock";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/page-header";
import { can, canSelf, getCurrentUser } from "@/lib/auth/session";
import { addDays, formatDay, formatTime, todayIn } from "@/lib/dates";
import { doctorDays, type DayRow } from "@/lib/me/data";
import { createClient } from "@/lib/supabase/server";
import { getDay } from "@/lib/timesheets/data";
import { cn } from "@/lib/utils";

import { OrgIdField } from "./org-id-field";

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

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  // A doctor's own login has no dashboard; their day starts at their schedule.
  if (user.doctorId && !can(user, "dashboard.view")) redirect("/app/my-schedule");

  const supabase = await createClient();
  const tz = user.entity.timezone;
  const today = todayIn(tz);
  const count = (q: PromiseLike<{ count: number | null }>) => Promise.resolve(q).then((r) => r.count ?? 0);
  const head = { count: "exact" as const, head: true };

  // What this login is allowed to see decides which panels are worth the
  // query: a doctor gets their own clock and schedule, whoever can see
  // attendance gets the branch board, and each approval row needs its own
  // permission (mirrors who could act on it in its own module).
  const showClock = canSelf(user, "self.clock") && user.doctorId !== null;
  const showBoard = can(user, "timesheets.view");
  const showSwaps = can(user, "requests.view");
  const showLeave = can(user, "leave.view") || can(user, "leave.approve");
  const showReg = user.isApprover || can(user, "timesheets.view");

  const [
    { data: steps },
    { data: progress },
    { data: entity },
    branches,
    users,
    published,
    pendingLeave,
    pendingReg,
    pendingSwaps,
    claimedOffers,
    doctorMeta,
    todayBoard,
    myToday,
    myUpcoming,
    myRecent,
  ] = await Promise.all([
    supabase.from("onboarding_steps").select("key, label, description").order("sort_order"),
    supabase.from("entity_onboarding_progress").select("step_key"),
    supabase.from("entities").select("pan, created_at, updated_at").eq("id", user.entity.id).maybeSingle(),
    count(supabase.from("branches").select("id", head)),
    count(supabase.from("users").select("id", head)),
    count(supabase.from("shifts").select("id", head).eq("publish_status", "published")),
    showLeave ? count(supabase.from("leave_requests").select("id", head).eq("status", "pending")) : Promise.resolve(0),
    showReg ? count(supabase.from("regularisation_requests").select("id", head).eq("status", "pending")) : Promise.resolve(0),
    showSwaps
      ? count(supabase.from("shift_swap_requests").select("id", head).in("status", ["pending_counterparty", "pending_approver"]))
      : Promise.resolve(0),
    showSwaps ? count(supabase.from("shift_offers").select("id", head).eq("status", "claimed")) : Promise.resolve(0),
    showClock ? supabase.from("doctors").select("checkin_mode").eq("id", user.doctorId as string).maybeSingle() : Promise.resolve({ data: null }),
    showBoard ? getDay(today, null) : Promise.resolve([]),
    showClock ? doctorDays(user.doctorId as string, today, today) : Promise.resolve([]),
    user.doctorId ? doctorDays(user.doctorId, today, addDays(today, 6)) : Promise.resolve([]),
    user.doctorId ? doctorDays(user.doctorId, addDays(today, -7), today) : Promise.resolve([]),
  ]);

  // Each step is done when the data says so; the progress table only adds to that.
  const done = new Set((progress ?? []).map((row) => row.step_key));
  if (entity?.pan) done.add("organisation_profile");
  if (branches > 0) done.add("first_branch");
  if (users > 1) done.add("invite_team");
  if (entity && new Date(entity.updated_at).getTime() - new Date(entity.created_at).getTime() > 60_000) done.add("configure_settings");
  if (published > 0) done.add("publish_first_roster");
  const checklist = steps ?? [];
  const remaining = checklist.filter((step) => !done.has(step.key)).length;

  // ---- Time Clock: the doctor's own shift today, with their check-in control.
  let timeClockPanel: React.ReactNode = null;
  if (showClock) {
    const d = myToday[0] ?? null;
    const a = d?.attendance ?? null;
    const isWorking = d?.dayType === "working";
    const done2 = Boolean(a?.actualIn && a?.actualOut);
    timeClockPanel = (
      <Card>
        <CardHeader>
          <CardTitle>Time Clock</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4 text-center">
          <LiveClock timeZone={tz} />
          {isWorking && d ? (
            <>
              <div className="text-sm text-muted-foreground">
                {formatTime(d.start)} – {formatTime(d.end)}
                {d.branchName ? ` · ${d.branchName}` : ""}
              </div>
              {done2 ? (
                <Badge tone="positive">Shift complete</Badge>
              ) : doctorMeta.data?.checkin_mode === "self" ? (
                <SelfClock shiftId={d.shiftId} checkedIn={Boolean(a?.actualIn)} />
              ) : (
                <p className="text-sm text-muted-foreground">Check in at the branch counter.</p>
              )}
              {a?.actualIn ? (
                <p className="text-xs text-muted-foreground">
                  In at {clockAt(a.actualIn, tz)}
                  {a.actualOut ? ` · out at ${clockAt(a.actualOut, tz)}` : ""}
                </p>
              ) : null}
            </>
          ) : (
            <div className="text-sm text-muted-foreground">{d ? DAY_LABEL[d.dayType] : "No shift scheduled"}</div>
          )}
          <Link href="/app/time-clock" className="text-sm font-medium text-primary hover:underline">
            Open Time Clock
          </Link>
        </CardContent>
      </Card>
    );
  }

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
    });
    const working = todayBoard.filter((r) => r.record?.actualIn && !r.record?.actualOut).map(toBoardRow);
    const noShow = todayBoard.filter((r) => !r.record?.actualIn).map(toBoardRow);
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

  const topPanels = [timeClockPanel, approvalsPanel, boardPanel].filter(Boolean);

  // ---- My Upcoming Shifts / My Recent Time Entries: the doctor's own login only.
  let upcomingPanel: React.ReactNode = null;
  let recentPanel: React.ReactNode = null;
  if (user.doctorId) {
    const upcoming = myUpcoming.filter((d) => d.date >= today);
    upcomingPanel = (
      <Card>
        <CardHeader>
          <CardTitle>My Upcoming Shifts</CardTitle>
          <CardDescription>Next 7 days</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {upcoming.length ? (
            <ul className="flex flex-col gap-2">
              {upcoming.map((d) => (
                <li key={d.shiftId} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
                  <span className="font-medium">{d.date === today ? "Today" : formatDay(d.date)}</span>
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
          <Link href="/app/my-schedule" className="text-sm font-medium text-primary hover:underline">
            View full schedule
          </Link>
        </CardContent>
      </Card>
    );

    const recent = myRecent
      .filter((d) => d.date < today && d.dayType === "working" && d.attendance)
      .slice()
      .reverse()
      .slice(0, 5);
    recentPanel = (
      <Card>
        <CardHeader>
          <CardTitle>My Recent Time Entries</CardTitle>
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
            <EmptyState title="No recent entries" description="Your check-ins from the last 7 days appear here." />
          )}
          <Link href="/app/my-schedule" className="text-sm font-medium text-primary hover:underline">
            View check-in history
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{user.entity.name}</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as {user.fullName} · {formatDay(today)}
        </p>
      </div>

      {topPanels.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{topPanels}</div> : null}
      {upcomingPanel || recentPanel ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {upcomingPanel}
          {recentPanel}
        </div>
      ) : null}

      {remaining > 0 && user.isEntityAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle>Get set up</CardTitle>
            <CardDescription>
              {remaining} of {checklist.length} steps left.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-3">
              {checklist.map((step) => {
                const complete = done.has(step.key);
                return (
                  <li key={step.key} className="flex items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
                        complete
                          ? "border-success bg-success text-success-foreground"
                          : "border-muted-foreground/40",
                      )}
                    >
                      {complete ? <Check className="size-3" /> : null}
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <span
                        className={cn(
                          "text-sm font-medium",
                          complete && "text-muted-foreground line-through",
                        )}
                      >
                        {step.label}
                      </span>
                      {step.description ? (
                        <span className="text-sm text-muted-foreground">
                          {step.description}
                        </span>
                      ) : null}
                    </span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Organisation ID</CardTitle>
          <CardDescription>
            Quote this when you contact support. It cannot be changed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OrgIdField orgId={user.entity.orgId} />
        </CardContent>
      </Card>
    </div>
  );
}
