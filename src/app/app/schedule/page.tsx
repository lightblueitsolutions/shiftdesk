import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, LayoutTemplate, Plus, Send, Wand2 } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { DayDetailButton } from "@/components/schedule/day-detail-button";
import { isMonth, monthRange, MonthGrid, type MonthEntry } from "@/components/schedule/month-grid";
import { ShiftRemoveButton } from "@/components/schedule/shift-remove-button";
import { WeekBoard, type Lane } from "@/components/schedule/week-board";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { addDays, formatDay, formatDayWithWeekday, formatTime, isIsoDate, weekStartOf, todayIn } from "@/lib/dates";
import { copyPreviousWeekAction, generateAction, publishWeekAction } from "@/lib/schedule/actions";
import { getWeek, listActiveBranches, type ShiftCell } from "@/lib/schedule/data";
import { listPresets } from "@/lib/schedule/presets";
import { weekWarnings } from "@/lib/schedule/warnings";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { cn } from "@/lib/utils";

import { ExportDayButton, type ExportDoctorRow } from "./export-day-button";
import { ScheduleExportButton } from "./export-button";

export const instant = false;

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage({ searchParams }: PageProps<"/app/schedule">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.view")) return <AccessDenied />;

  const params = await searchParams;
  const today = todayIn(user.entity.timezone);
  const monday = weekStartOf(isIsoDate(params.week) ? params.week : today);
  const view = params.view === "month" ? "month" : "week";
  const month = isMonth(params.month) ? params.month : (isIsoDate(params.week) ? addDays(monday, 3) : today).slice(0, 7);
  const range = monthRange(month);
  const [branches, globalBranchId] = await Promise.all([listActiveBranches(), getActiveSelectedBranchId()]);
  // The top-bar selector sets the default when the URL carries no branch of
  // its own. An explicit `?branch=` — including the filter's own "All
  // branches" (empty string) — overrides it, so navigating within the page
  // never snaps back to the global choice.
  const branchId =
    typeof params.branch !== "string"
      ? globalBranchId
      : branches.some((b) => b.id === params.branch)
        ? params.branch
        : null;
  const notice = typeof params.notice === "string" ? params.notice : null;

  const week =
    view === "month" ? await getWeek(range.days[0], branchId, range.days.length) : await getWeek(monday, branchId);
  const canManage = can(user, "schedule.manage");
  const canPublish = can(user, "schedule.publish");

  // The drag-and-drop board needs one branch's default shifts as its lanes,
  // so it only replaces the table once a specific branch is in view and that
  // branch actually has active shift templates to show as rows. A tenant
  // with exactly one branch never has a `branchId` to narrow to — the
  // cookie/URL resolver returns null on purpose when there's nothing to
  // narrow (selection-logic.ts) and the branch picker itself is hidden —
  // so the single branch still counts as "in view" here, the same fallback
  // already used below for the per-day image export.
  const effectiveBranchId = branchId ?? (branches.length === 1 ? branches[0].id : null);
  const presets = view === "week" && effectiveBranchId ? await listPresets() : [];
  const lanes: Lane[] = presets
    .filter((p) => p.isActive && p.branchId === effectiveBranchId)
    .map((p) => ({ id: p.id, name: p.name, days: p.days }));
  const useBoard = view === "week" && !!effectiveBranchId && lanes.length > 0;

  const qs = (w: string) => `/app/schedule?week=${w}${branchId ? `&branch=${branchId}` : ""}`;
  const monthQs = (m: string) => `/app/schedule?view=month&month=${m}${branchId ? `&branch=${branchId}` : ""}`;
  const here = view === "month" ? monthQs(month) : qs(monday);
  const doctorName = new Map(week.doctors.map((d) => [d.id, d.fullName]));
  // Roster checks for the week on screen (B-11, B-12); the month view skips them.
  const warnings = view === "week" && (canManage || canPublish) ? await weekWarnings(week.days, week.doctors.map((d) => d.id)) : [];
  const monthEntries = new Map<string, MonthEntry[]>();
  if (view === "month") {
    for (const s of week.shifts) {
      const e: MonthEntry = {
        key: s.id,
        text: doctorName.get(s.doctorId) ?? "",
        sub: s.dayType === "working" ? `${formatTime(s.start)} – ${formatTime(s.end)}${branchId ? "" : ` · ${s.branchName ?? ""}`}` : s.dayType === "leave" ? "On leave" : "Off",
        href: canManage ? `/app/schedule/shift?doctor=${s.doctorId}&date=${s.date}&id=${s.id}&returnTo=${encodeURIComponent(here)}` : null,
        tone: s.dayType === "leave" ? "leave" : s.dayType !== "working" ? "off" : s.published ? "working" : "draft",
      };
      monthEntries.set(s.date, [...(monthEntries.get(s.date) ?? []), e]);
    }
  }
  const hidden = (
    <>
      <input type="hidden" name="week" value={monday} />
      <input type="hidden" name="branch" value={branchId ?? ""} />
      <input type="hidden" name="returnTo" value={here} />
    </>
  );

  const byCell = new Map<string, ShiftCell[]>();
  for (const s of week.shifts) {
    const key = `${s.doctorId}|${s.date}`;
    byCell.set(key, [...(byCell.get(key) ?? []), s]);
  }

  // Export (spec §13) is one image per branch per day, so it only makes
  // sense once the view already names a single branch — explicitly, or
  // because the organisation only has the one.
  const exportBranchId = effectiveBranchId;
  const exportBranchName = branches.find((b) => b.id === exportBranchId)?.name ?? "";
  const exportRowsByDay = new Map<string, ExportDoctorRow[]>();
  if (exportBranchId) {
    for (const d of week.days) {
      const rows = week.doctors
        .map((doc) => {
          const cell = (byCell.get(`${doc.id}|${d}`) ?? []).find((c) => c.dayType === "working" && c.start && c.end);
          return cell ? { fullName: doc.fullName, time: `${formatTime(cell.start)} – ${formatTime(cell.end)}`, start: cell.start! } : null;
        })
        .filter((r): r is NonNullable<typeof r> => r !== null)
        .sort((a, b) => a.start.localeCompare(b.start))
        .map(({ fullName, time }) => ({ fullName, time }));
      exportRowsByDay.set(d, rows);
    }
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader
        title="Schedule"
        description="Roster from Sunday to Saturday. Changes stay as drafts until they are published."
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border p-0.5" role="tablist" aria-label="View">
          <Link href={qs(monday)} role="tab" aria-selected={view === "week"} className={cn("rounded px-3 py-1.5 text-sm font-medium", view === "week" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            Week
          </Link>
          <Link href={monthQs(month)} role="tab" aria-selected={view === "month"} className={cn("rounded px-3 py-1.5 text-sm font-medium", view === "month" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            Month
          </Link>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {canManage ? (
            <Button asChild>
              <Link href={`/app/schedule/shift?returnTo=${encodeURIComponent(here)}`}>
                <Plus />
                Add shift
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link href="/app/schedule/presets">
              <LayoutTemplate />
              Default shifts
            </Link>
          </Button>
          <ScheduleExportButton
            today={today}
            branches={branches}
            doctors={week.doctors.map((d) => ({ id: d.id, name: d.fullName }))}
            defaultBranchId={branchId}
          />
        </div>
      </div>

      {view === "week" ? (
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Previous week">
            <Link href={qs(addDays(monday, -7))}>
              <ChevronLeft />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={qs(weekStartOf(today))}>This week</Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label="Next week">
            <Link href={qs(addDays(monday, 7))}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        <span className="text-sm font-medium">
          {formatDayWithWeekday(week.days[0])} – {formatDayWithWeekday(week.days[6])}
        </span>

        {branches.length > 1 ? (
          <form method="get" action="/app/schedule" className="flex items-center gap-2">
            <input type="hidden" name="week" value={monday} />
            <label htmlFor="branch-filter" className="sr-only">
              Branch
            </label>
            <Select id="branch-filter" name="branch" defaultValue={branchId ?? ""} className="w-44">
              <option value="">All branches</option>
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
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {canManage ? (
            <>
              <form action={generateAction}>
                {hidden}
                <input type="hidden" name="scope" value="week" />
                <Button type="submit" variant="outline">
                  <Wand2 />
                  Fill week from templates
                </Button>
              </form>
              <form action={generateAction}>
                {hidden}
                <input type="hidden" name="scope" value="month" />
                <Button type="submit" variant="outline">
                  Fill {new Date(`${addDays(monday, 3)}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", timeZone: "UTC" })}
                </Button>
              </form>
              <form action={copyPreviousWeekAction}>
                {hidden}
                <ConfirmSubmit
                  variant="outline"
                  question={`Copy every shift from ${formatDay(addDays(monday, -7))} – ${formatDay(addDays(monday, -1))} into this week as drafts? Days that already have a shift are kept.`}
                  confirmLabel="Copy"
                  pendingLabel="Copying…"
                >
                  <Copy />
                  Copy last week
                </ConfirmSubmit>
              </form>
            </>
          ) : null}
          {canPublish ? (
            <form action={publishWeekAction}>
              {hidden}
              <ConfirmSubmit
                disabled={week.drafts === 0}
                question={`Publish ${week.drafts} draft${week.drafts === 1 ? "" : "s"}? Doctors are notified.${warnings.length ? ` ${warnings.length} warning${warnings.length === 1 ? "" : "s"} below.` : ""}`}
                confirmLabel="Publish"
                pendingLabel="Publishing…"
              >
                <Send />
                Publish{week.drafts ? ` ${week.drafts} draft${week.drafts === 1 ? "" : "s"}` : "ed"}
              </ConfirmSubmit>
            </form>
          ) : null}
        </div>
      </div>
      ) : null}

      {notice ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      {warnings.length ? (
        <div className="rounded-md bg-[var(--amber-bg)] px-3 py-2 text-sm text-[var(--amber)]">
          <div className="font-medium">Check before publishing</div>
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w.key}>{w.text}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {view === "week" && canManage && effectiveBranchId && !useBoard ? (
        <p className="text-sm text-muted-foreground">
          <Link href="/app/schedule/presets/new" className="font-medium text-primary underline-offset-4 hover:underline">
            Set up a default shift
          </Link>{" "}
          for this branch to switch this view to a drag-and-drop board.
        </p>
      ) : null}

      {view === "month" ? (
        <MonthGrid
          month={month}
          today={today}
          entries={monthEntries}
          hrefFor={monthQs}
          addHref={canManage ? (d) => `/app/schedule/shift?date=${d}&returnTo=${encodeURIComponent(here)}` : undefined}
        />
      ) : week.doctors.length === 0 ? (
        <EmptyState
          title="No doctors to roster"
          description="Add doctors and assign them to a branch first."
          action={
            <Button asChild>
              <Link href="/app/doctors/new">Add doctor</Link>
            </Button>
          }
        />
      ) : useBoard ? (
        <WeekBoard
          days={week.days}
          today={today}
          branchId={effectiveBranchId!}
          branches={branches}
          lanes={lanes}
          doctors={week.doctors}
          shifts={week.shifts}
          here={here}
          canManage={canManage}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[960px] border-collapse text-sm">
            <thead>
              <tr className="border-b bg-muted/40">
                <th scope="col" className="sticky left-0 z-10 w-52 bg-muted/40 px-3 py-2 text-left font-medium">
                  Doctor
                </th>
                {week.days.map((d) => (
                  <th
                    key={d}
                    scope="col"
                    className={cn("px-2 py-2 text-left font-medium", d === today && "text-primary")}
                  >
                    <span className="flex items-center gap-1">
                      {formatDayWithWeekday(d)}
                      {canManage ? (
                        <DayDetailButton
                          date={d}
                          branches={branches}
                          lockedBranchId={effectiveBranchId}
                          doctors={week.doctors}
                          shifts={week.shifts.filter((s) => s.date === d)}
                          canManage={canManage}
                          returnTo={here}
                        />
                      ) : null}
                      {exportBranchId ? (
                        <ExportDayButton
                          branchName={exportBranchName}
                          dayLabel={formatDayWithWeekday(d)}
                          fileLabel={d}
                          doctors={exportRowsByDay.get(d) ?? []}
                        />
                      ) : null}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {week.doctors.map((doc) => (
                <tr key={doc.id} className="border-b last:border-0">
                  <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left align-top font-normal">
                    <div className="font-medium">{doc.fullName}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      {doc.category === "on_call" ? <Badge>On-call</Badge> : null}
                      {doc.category === "permanent" ? (
                        canManage ? (
                          <Link
                            href={`/app/schedule/templates/${doc.id}?returnTo=${encodeURIComponent(here)}`}
                            className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                          >
                            {doc.hasTemplate ? "Weekly template" : "Set weekly template"}
                          </Link>
                        ) : !doc.hasTemplate ? (
                          <span className="text-muted-foreground">No template</span>
                        ) : null
                      ) : null}
                    </div>
                  </th>
                  {week.days.map((d) => {
                    const cells = byCell.get(`${doc.id}|${d}`) ?? [];
                    const addHref = `/app/schedule/shift?doctor=${doc.id}&date=${d}&returnTo=${encodeURIComponent(here)}`;
                    return (
                      <td key={d} className={cn("px-1.5 py-1.5 align-top", d === today && "bg-primary/5")}>
                        <div className="flex flex-col gap-1">
                          {cells.map((s) => (
                            <ShiftChip
                              key={s.id}
                              shift={s}
                              href={
                                canManage
                                  ? `/app/schedule/shift?doctor=${doc.id}&date=${d}&id=${s.id}&returnTo=${encodeURIComponent(here)}`
                                  : null
                              }
                              canRemove={canManage && s.dayType === "working"}
                            />
                          ))}
                          {canManage && cells.every((c) => c.dayType === "working") ? (
                            <Link
                              href={addHref}
                              aria-label={`Add a shift for ${doc.fullName} on ${formatDay(d)}`}
                              className="flex h-7 items-center justify-center rounded border border-dashed text-muted-foreground opacity-60 transition hover:bg-secondary hover:opacity-100"
                            >
                              <Plus className="size-3.5" />
                            </Link>
                          ) : null}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Dashed outline = draft, not yet visible to doctors. Solid = published.
      </p>
    </div>
  );
}

function ShiftChip({ shift, href, canRemove }: { shift: ShiftCell; href: string | null; canRemove?: boolean }) {
  const label =
    shift.dayType === "working" ? (
      <>
        <span className="font-medium">{shift.branchName ?? "—"}</span>
        <span className="block text-[11px] text-muted-foreground">
          {formatTime(shift.start)} – {formatTime(shift.end)}
        </span>
      </>
    ) : shift.dayType === "weekly_off" ? (
      <span className="text-muted-foreground">Weekly off</span>
    ) : shift.dayType === "leave" ? (
      <span>On leave</span>
    ) : (
      <span className="text-muted-foreground">Off</span>
    );

  const className = cn(
    "block rounded border px-2 py-1 text-xs leading-tight",
    shift.published ? "border-solid" : "border-dashed",
    shift.dayType === "working" && "border-primary/40 bg-primary/5",
    shift.dayType === "leave" && "border-amber-400/60 bg-amber-50 dark:bg-amber-950/30",
    shift.dayType !== "working" && shift.dayType !== "leave" && "bg-muted/40",
    canRemove && "pr-6",
  );
  const title = `${shift.published ? "Published" : "Draft"}${shift.note ? ` · ${shift.note}` : ""}`;

  const body = href ? (
    <Link href={href} className={cn(className, "transition hover:border-primary")} title={title}>
      {label}
    </Link>
  ) : (
    <div className={className} title={title}>
      {label}
    </div>
  );
  if (!canRemove) return body;
  return (
    <div className="group relative">
      {body}
      <ShiftRemoveButton shiftId={shift.id} label="Remove this shift" />
    </div>
  );
}
