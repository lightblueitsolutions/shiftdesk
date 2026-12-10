import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarOff, ClipboardPen } from "lucide-react";

import { clock } from "@/components/regularisation/status";
import { isMonth, monthRange, MonthGrid, type MonthEntry } from "@/components/schedule/month-grid";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, canSelf, getCurrentUser } from "@/lib/auth/session";
import { formatDay, formatDayWithWeekday, formatTime, todayIn } from "@/lib/dates";
import { doctorDays, scheduleDoctors, windowAround, type DayRow } from "@/lib/me/data";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "My Schedule" };

const DAY_LABEL: Record<DayRow["dayType"], string> = {
  working: "",
  weekly_off: "Weekly off",
  off_day: "Off day",
  leave: "On leave",
};

const ATTENDANCE: Record<string, { label: string; tone: "neutral" | "positive" | "warning" | "danger" }> = {
  present: { label: "Present", tone: "positive" },
  regularised: { label: "Regularised", tone: "positive" },
  missed: { label: "Missed", tone: "danger" },
  unpaid: { label: "Unpaid", tone: "danger" },
  on_leave: { label: "On leave", tone: "neutral" },
  scheduled: { label: "Checked in", tone: "warning" },
};

export default async function MySchedulePage({ searchParams }: PageProps<"/app/my-schedule">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const staff = can(user, "schedule.view");
  if (!staff && !canSelf(user, "self.schedule")) redirect("/app");

  const params = await searchParams;
  const doctors = staff ? await scheduleDoctors() : [];
  const doctorId =
    staff && typeof params.doctor === "string" && doctors.some((d) => d.id === params.doctor)
      ? params.doctor
      : (user.doctorId ?? doctors[0]?.id ?? null);
  const self = doctorId !== null && doctorId === user.doctorId;

  const today = todayIn(user.entity.timezone);
  const { past, future } = windowAround(today);
  const month = isMonth(params.month) ? params.month : today.slice(0, 7);
  const range = monthRange(month);
  const [days, monthDays] = doctorId
    ? await Promise.all([doctorDays(doctorId, past, future), doctorDays(doctorId, range.days[0], range.days[range.days.length - 1])])
    : [[], []];
  const monthEntries = new Map<string, MonthEntry[]>();
  for (const d of monthDays) {
    monthEntries.set(d.date, [
      ...(monthEntries.get(d.date) ?? []),
      {
        key: d.shiftId,
        text: d.dayType === "working" ? `${formatTime(d.start)} – ${formatTime(d.end)}` : DAY_LABEL[d.dayType],
        sub: d.dayType === "working" ? (d.branchName ?? undefined) : undefined,
        tone: d.dayType === "leave" ? "leave" : d.dayType !== "working" ? "off" : d.draft ? "draft" : "working",
      },
    ]);
  }
  const monthHref = (m: string) => `/app/my-schedule?month=${m}${staff && doctorId ? `&doctor=${doctorId}` : ""}`;
  const upcoming = days.filter((d) => d.date >= today);
  // A shift joins the history as soon as it is checked out, not the next
  // morning (Demo audit B-14).
  const history = days
    .filter((d) => (d.date < today || Boolean(d.attendance?.actualOut)) && d.dayType === "working")
    .reverse();
  const tz = user.entity.timezone;
  const hhmm = (m: number | null) => (m == null ? "—" : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title={self || !staff ? "My Schedule" : "Doctor Schedule"}
        description="The next four weeks across every branch, and the last 30 days of check-ins."
        actions={
          self ? (
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link href="/app/regularisation/new">
                  <ClipboardPen />
                  Regularise
                </Link>
              </Button>
              {can(user, "leave.view") || can(user, "leave.approve") ? (
                <Button asChild variant="outline">
                  <Link href="/app/leave/new">
                    <CalendarOff />
                    Apply for leave
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      {staff ? (
        <form method="get" className="flex items-center gap-2">
          <Select name="doctor" defaultValue={doctorId ?? ""} className="w-72" aria-label="Doctor">
            {doctors.map((d) => (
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

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Upcoming</h2>
        {upcoming.length ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((d) => (
              <div
                key={d.shiftId}
                className={cn(
                  "rounded-lg border bg-card p-3 text-sm",
                  d.date === today && "border-primary",
                  d.dayType !== "working" && "bg-muted/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{d.date === today ? `Today, ${formatDayWithWeekday(d.date)}` : formatDayWithWeekday(d.date)}</span>
                  {d.draft ? <Badge tone="warning">Draft</Badge> : null}
                </div>
                <div className="mt-1 text-muted-foreground">
                  {d.dayType === "working"
                    ? `${formatTime(d.start)} – ${formatTime(d.end)}${d.branchName ? ` · ${d.branchName}` : ""}`
                    : DAY_LABEL[d.dayType]}
                </div>
                {d.note && d.dayType === "working" ? <div className="mt-1 text-xs text-muted-foreground">{d.note}</div> : null}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing rostered" description="No published shifts in the next four weeks." />
        )}
      </section>

      {doctorId ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold">Month view</h2>
          <MonthGrid month={month} today={today} entries={monthEntries} hrefFor={monthHref} />
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 id="check-in-history" className="scroll-mt-20 text-base font-semibold">Check-in history</h2>
        {history.length ? (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Scheduled</TableHead>
                  <TableHead>In – Out</TableHead>
                  <TableHead className="text-right">Paid hours</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((d) => {
                  const a = d.attendance;
                  const status = a ? (ATTENDANCE[a.status] ?? { label: a.status, tone: "neutral" as const }) : null;
                  const worked = a && (a.status === "present" || a.status === "regularised");
                  return (
                    <TableRow key={d.shiftId}>
                      <TableCell className="font-medium">
                        {formatDay(d.date)}
                        {d.branchName ? <span className="font-normal text-muted-foreground"> · {d.branchName}</span> : null}
                      </TableCell>
                      <TableCell className="font-mono text-[13px] tabular-nums">
                        {formatTime(d.start)} – {formatTime(d.end)}
                      </TableCell>
                      <TableCell className="font-mono text-[13px] tabular-nums">
                        {a?.actualIn ? clock(a.actualIn, tz) : "—"} – {a?.actualOut ? clock(a.actualOut, tz) : "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-[13px] tabular-nums">
                        {worked ? hhmm((a.regularMinutes ?? 0) + (a.otMinutes ?? 0)) : "—"}
                        {/* Overtime was folded into the total and never shown (audit 2.20). */}
                        {worked && a.otMinutes ? (
                          <div className="text-[11px] text-muted-foreground">incl. {hhmm(a.otMinutes)} OT</div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          {status ? <Badge tone={status.tone}>{status.label}</Badge> : <Badge tone="danger">No check-in</Badge>}
                          {a?.lateTreatment === "deducted" ? (
                            // Say what it cost: the pay cut is the round-off
                            // band, already out of the hours shown (Demo audit B-03).
                            <Badge tone="warning">
                              {a.lateMinutes} min late, {a.lateCutMinutes} min unpaid
                            </Badge>
                          ) : null}
                          {a?.lateTreatment === "waived" ? <Badge>{a.lateMinutes} min late, waived</Badge> : null}
                          {a?.autoCheckedOut ? <Badge tone="warning">Auto checked out, no overtime</Badge> : null}
                          {d.pendingRegularisation ? (
                            <Badge tone="warning">Regularisation pending</Badge>
                          ) : !worked && self ? (
                            <Link href={`/app/regularisation/new?shift=${d.shiftId}`} className="text-xs font-medium text-primary hover:underline">
                              Regularise
                            </Link>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <EmptyState title="No past shifts" description="Nothing was rostered in the last 30 days." />
        )}
      </section>
    </div>
  );
}
