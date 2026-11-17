import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Copy, Plus, Send, Wand2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { addDays, formatDay, formatTime, isIsoDate, mondayOf, todayIn } from "@/lib/dates";
import { copyPreviousWeekAction, generateAction, publishWeekAction } from "@/lib/schedule/actions";
import { getWeek, listActiveBranches, type ShiftCell } from "@/lib/schedule/data";
import { cn } from "@/lib/utils";

import { ExportDayButton, type ExportDoctorRow } from "./export-day-button";

export const instant = false;

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage({ searchParams }: PageProps<"/app/schedule">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.view")) notFound();

  const params = await searchParams;
  const today = todayIn(user.entity.timezone);
  const monday = mondayOf(isIsoDate(params.week) ? params.week : today);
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

  const week = await getWeek(monday, branchId);
  const canManage = can(user, "schedule.manage");
  const canPublish = can(user, "schedule.publish");

  const qs = (w: string) => `/app/schedule?week=${w}${branchId ? `&branch=${branchId}` : ""}`;
  const here = qs(monday);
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
  const exportBranchId = branchId ?? (branches.length === 1 ? branches[0].id : null);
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
        description="Weekly roster. Changes stay as drafts until the week is published."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Previous week">
            <Link href={qs(addDays(monday, -7))}>
              <ChevronLeft />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={qs(mondayOf(today))}>This week</Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label="Next week">
            <Link href={qs(addDays(monday, 7))}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        <span className="text-sm font-medium">
          {formatDay(week.days[0])} – {formatDay(week.days[6])}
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
                <Button type="submit" variant="outline">
                  <Copy />
                  Copy last week
                </Button>
              </form>
            </>
          ) : null}
          {canPublish ? (
            <form action={publishWeekAction}>
              {hidden}
              <Button type="submit" disabled={week.drafts === 0}>
                <Send />
                Publish{week.drafts ? ` ${week.drafts} draft${week.drafts === 1 ? "" : "s"}` : "ed"}
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      {notice ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      {week.doctors.length === 0 ? (
        <EmptyState
          title="No doctors to roster"
          description="Add doctors and assign them to a branch first."
          action={
            <Button asChild>
              <Link href="/app/doctors/new">Add doctor</Link>
            </Button>
          }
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
                      {formatDay(d)}
                      {exportBranchId ? (
                        <ExportDayButton
                          branchName={exportBranchName}
                          dayLabel={formatDay(d)}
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

function ShiftChip({ shift, href }: { shift: ShiftCell; href: string | null }) {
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
  );
  const title = `${shift.published ? "Published" : "Draft"}${shift.note ? ` · ${shift.note}` : ""}`;

  return href ? (
    <Link href={href} className={cn(className, "transition hover:border-primary")} title={title}>
      {label}
    </Link>
  ) : (
    <div className={className} title={title}>
      {label}
    </div>
  );
}
