import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LogIn, LogOut } from "lucide-react";

import { clock } from "@/components/regularisation/status";
import { Notice } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDurationWorked } from "@/lib/duration";
import { addDays, formatDay, formatTime, shiftHasEnded, todayIn } from "@/lib/dates";
import { doctorDays } from "@/lib/me/data";
import { listActiveBranches } from "@/lib/schedule/data";
import { getCheckinOverdueHours } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { checkInAction, checkOutAction } from "@/lib/timesheets/actions";
import { getDay } from "@/lib/timesheets/data";

import { MissedShiftPrompt } from "@/components/timesheets/missed-prompt";
import { SelfClock } from "@/components/timesheets/self-clock";

export const instant = false;

export const metadata: Metadata = { title: "Time Clock" };

export default async function TimeClockPage({ searchParams }: PageProps<"/app/time-clock">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const counter = can(user, "timesheets.manage");
  if (!counter && !user.doctorId) redirect("/app");

  const params = await searchParams;
  const tz = user.entity.timezone;
  const today = todayIn(tz);

  // A doctor's own clock.
  let mine: React.ReactNode = null;
  if (user.doctorId) {
    const supabase = await createClient();
    const { data: me } = await supabase.from("doctors").select("checkin_mode").eq("id", user.doctorId).maybeSingle();
    const [week, overdueHours] = await Promise.all([
      doctorDays(user.doctorId, addDays(today, -7), today),
      getCheckinOverdueHours(user.entity.id),
    ]);
    // An earlier shift still checked in blocks a new one (selfClockAction
    // refuses it), so it is the only thing shown here until it is resolved
    // — showing today's "Check in" alongside it would just invite the
    // doctor to try it and get turned away.
    const openPrior = week.find((d) => d.date < today && d.attendance?.actualIn && !d.attendance.actualOut);
    const days = openPrior
      ? [openPrior]
      : week.filter((d) => d.dayType === "working" && d.date === today);
    mine = (
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Your shifts</h2>
        {openPrior ? (
          <p className="text-sm text-muted-foreground">
            You never checked out of this shift. Check out below, or regularise it, before today&apos;s shift opens up.
          </p>
        ) : null}
        {days.length ? (
          days.map((d) => {
            const a = d.attendance;
            const done = a?.actualIn && a.actualOut;
            return (
              <Card key={d.shiftId}>
                <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-sm">
                    <div className="font-medium">
                      {formatDay(d.date)} · {formatTime(d.start)} – {formatTime(d.end)}
                    </div>
                    <div className="text-muted-foreground">
                      {d.branchName}
                      {a?.actualIn ? ` · in at ${clock(a.actualIn, tz)}` : ""}
                      {a?.actualOut ? ` · out at ${clock(a.actualOut, tz)}` : ""}
                      {a?.actualIn && a.actualOut ? ` · ${formatDurationWorked(a.actualIn, a.actualOut)} worked` : ""}
                    </div>
                  </div>
                  {done ? (
                    <Badge tone="positive">Done</Badge>
                  ) : !a?.actualIn && d.start && d.end && shiftHasEnded(d.date, d.start, d.end, tz) ? (
                    <MissedShiftPrompt shiftId={d.shiftId} pending={d.pendingRegularisation} />
                  ) : me?.checkin_mode === "self" ? (
                    <SelfClock shiftId={d.shiftId} checkedIn={Boolean(a?.actualIn)} actualInAt={a?.actualIn ?? null} overdueHours={overdueHours} />
                  ) : (
                    <span className="text-sm text-muted-foreground">Check in at the branch counter.</span>
                  )}
                </CardContent>
              </Card>
            );
          })
        ) : (
          <EmptyState title="No shift today" description="You have no published shift today." />
        )}
      </section>
    );
  }

  // The counter board: today's shifts at one branch.
  let board: React.ReactNode = null;
  if (counter) {
    const branches = await listActiveBranches();
    const branchId =
      typeof params.branch === "string" && branches.some((b) => b.id === params.branch) ? params.branch : (branches[0]?.id ?? null);
    const rows = branchId ? await getDay(today, branchId) : [];
    const here = `/app/time-clock${branchId ? `?branch=${branchId}` : ""}`;
    board = (
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Counter check-in · {formatDay(today)}</h2>
          <form method="get" className="flex items-center gap-2">
            <Select name="branch" defaultValue={branchId ?? ""} className="w-48" aria-label="Branch">
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Button type="submit" variant="outline">
              Show
            </Button>
          </form>
        </div>
        {rows.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {rows.map((r) => {
              const rec = r.record;
              const done = rec?.actualIn && rec.actualOut;
              const action = rec?.actualIn ? checkOutAction.bind(null, r.shiftId) : checkInAction.bind(null, r.shiftId);
              return (
                <div key={r.shiftId} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{r.doctorName}</div>
                    <div className="text-muted-foreground">
                      {formatTime(r.start)} – {formatTime(r.end)}
                      {rec?.actualIn ? ` · in ${clock(rec.actualIn, tz)}` : ""}
                      {rec?.actualOut ? ` · out ${clock(rec.actualOut, tz)}` : ""}
                    </div>
                  </div>
                  {done ? (
                    <Badge tone="positive">Done</Badge>
                  ) : rec?.status === "missed" ? (
                    <Badge tone="danger">Missed</Badge>
                  ) : (
                    <form action={action}>
                      <input type="hidden" name="returnTo" value={here} />
                      <Button type="submit" variant={rec?.actualIn ? "outline" : "default"}>
                        {rec?.actualIn ? <LogOut /> : <LogIn />}
                        {rec?.actualIn ? "Check out" : "Check in"}
                      </Button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState title="No shifts today" description="Nobody is rostered at this branch today." />
        )}
        <p className="text-xs text-muted-foreground">
          The time recorded is the moment you press the button. For a different time, use{" "}
          <Link href={`/app/timesheets?date=${today}${branchId ? `&branch=${branchId}` : ""}`} className="underline">
            Timesheets
          </Link>
          .
        </p>
      </section>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Time Clock"
        description="Check in when the shift starts and out when it ends. Pay is worked out from these times after the branch's round-off rules."
      />
      <Notice text={params.notice} />
      {mine}
      {board}
    </div>
  );
}
