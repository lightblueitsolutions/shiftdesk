import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, LogIn, LogOut } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { addDays, formatDay, formatTime, isIsoDate, shiftHasEnded, todayIn, wallTime } from "@/lib/dates";
import { scheduleDoctors } from "@/lib/me/data";
import { listActiveBranches } from "@/lib/schedule/data";
import { checkInAction, checkOutAction } from "@/lib/timesheets/actions";
import { getDay, type TimesheetRow } from "@/lib/timesheets/data";

export const instant = false;

export const metadata: Metadata = { title: "Timesheets" };

export default async function TimesheetsPage({ searchParams }: PageProps<"/app/timesheets">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "timesheets.view")) return <AccessDenied />;

  const params = await searchParams;
  const tz = user.entity.timezone;
  const today = todayIn(tz);
  const date = isIsoDate(params.date) ? params.date : today;
  const [branches, doctors, globalBranchId] = await Promise.all([
    listActiveBranches(),
    scheduleDoctors(),
    getActiveSelectedBranchId(),
  ]);
  // The top-bar selector sets the default when the URL carries no branch of
  // its own. An explicit `?branch=` — including the filter's own "All
  // branches" (empty string) — overrides it.
  const branchId =
    typeof params.branch !== "string"
      ? globalBranchId
      : branches.some((b) => b.id === params.branch)
        ? params.branch
        : null;
  const doctorId = typeof params.doctor === "string" && doctors.some((d) => d.id === params.doctor) ? params.doctor : null;
  const notice = typeof params.notice === "string" ? params.notice : null;

  const rows = await getDay(date, branchId, doctorId);
  const canManage = can(user, "timesheets.manage");
  const canBackdate = canManage || can(user, "timesheets.backdate");
  const canEdit = canManage || can(user, "timesheets.edit");
  const canAct = canManage || canBackdate || canEdit;
  const qs = (d: string) =>
    `/app/timesheets?date=${d}${branchId ? `&branch=${branchId}` : ""}${doctorId ? `&doctor=${doctorId}` : ""}`;
  const here = qs(date);

  const hhmm = (m: number | null) => (m == null ? "—" : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`);
  const totals = rows.reduce(
    (t, r) => ({ regular: t.regular + (r.record?.regularMinutes ?? 0), ot: t.ot + (r.record?.otMinutes ?? 0) }),
    { regular: 0, ot: 0 },
  );

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader
        title="Timesheets"
        description="Counter check-in and check-out. Pay is calculated from effective times, after the branch's round-off rules."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Previous day">
            <Link href={qs(addDays(date, -1))}>
              <ChevronLeft />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={qs(today)}>Today</Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label="Next day">
            <Link href={qs(addDays(date, 1))}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        <form method="get" action="/app/timesheets" className="flex flex-wrap items-center gap-2">
          <label htmlFor="ts-date" className="sr-only">
            Date
          </label>
          <input
            id="ts-date"
            type="date"
            name="date"
            defaultValue={date}
            className="h-9 rounded-md border bg-transparent px-3 text-sm"
          />
          {branches.length > 1 ? (
            <Select name="branch" defaultValue={branchId ?? ""} className="w-44" aria-label="Branch">
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          ) : null}
          <Select name="doctor" defaultValue={doctorId ?? ""} className="w-48" aria-label="Doctor">
            <option value="">All doctors</option>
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
        <span className="ml-auto text-sm font-medium">{formatDay(date)}</span>
      </div>

      {notice ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          title="No shifts on this day"
          description="Shifts appear here once they are on the roster."
          action={
            <Button asChild variant="outline">
              <Link href={`/app/schedule?week=${date}`}>Open the schedule</Link>
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Doctor</TableHead>
              <TableHead>Scheduled</TableHead>
              <TableHead>Actual</TableHead>
              <TableHead>Effective</TableHead>
              <TableHead>Late</TableHead>
              <TableHead className="text-right">Regular</TableHead>
              <TableHead className="text-right">OT</TableHead>
              {canAct ? <TableHead className="text-right">Action</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.shiftId}>
                <TableCell>
                  {canAct ? (
                    <Link
                      href={`/app/timesheets/${r.shiftId}?returnTo=${encodeURIComponent(here)}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {r.doctorName}
                    </Link>
                  ) : (
                    <span className="font-medium">{r.doctorName}</span>
                  )}
                  <div className="text-xs text-muted-foreground">
                    {r.branchName}
                    {r.category === "on_call" ? " · On-call" : ""}
                    {r.published ? "" : " · Draft shift"}
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  {formatTime(r.start)} – {formatTime(r.end)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  {r.record?.status === "missed" || (!r.record?.actualIn && shiftHasEnded(r.date, r.start, r.end, tz)) ? (
                    <Badge tone="danger">Missed</Badge>
                  ) : r.record?.actualIn ? (
                    <>
                      {`${wallTime(r.record.actualIn, tz)} – ${wallTime(r.record.actualOut, tz) || "…"}`}
                      {/* Approved regularisations were indistinguishable from live check-ins (audit 2.20). */}
                      {r.record.status === "regularised" ? <span className="ml-1.5 inline-block"><Badge>Regularised</Badge></span> : null}
                      {/* Entry source visible at a glance (Ibrahim, 10 Dec 2026): typed vs captured live. */}
                      {r.record.backdated ? (
                        <span className="ml-1.5 inline-block" title="Typed in after the fact, not captured at the moment of check-in/out.">
                          <Badge tone="warning">Typed</Badge>
                        </span>
                      ) : null}
                    </>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  {r.record?.effectiveIn
                    ? `${wallTime(r.record.effectiveIn, tz)} – ${wallTime(r.record.effectiveOut, tz) || "…"}`
                    : "—"}
                </TableCell>
                <TableCell>
                  <LateBadge row={r} />
                </TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{hhmm(r.record?.regularMinutes ?? null)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{hhmm(r.record?.otMinutes ?? null)}</TableCell>
                {canAct ? (
                  <TableCell className="text-right">
                    <RowAction
                      row={r}
                      returnTo={here}
                      // "Now" only while the shift is running. Once it has
                      // ended with no check-in it is missed: typed times or
                      // the doctor's regularisation, never a fresh check-in.
                      live={
                        (r.date === today || r.date === addDays(today, -1)) &&
                        (Boolean(r.record?.actualIn) || !shiftHasEnded(r.date, r.start, r.end, tz))
                      }
                      canBackdate={canBackdate}
                      canEdit={canEdit}
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
            <TableRow className="font-medium">
              <TableCell colSpan={5}>Total effective hours</TableCell>
              <TableCell className="text-right font-mono text-[13px] tabular-nums">{hhmm(totals.regular)}</TableCell>
              <TableCell className="text-right font-mono text-[13px] tabular-nums">{hhmm(totals.ot)}</TableCell>
              {canAct ? <TableCell /> : null}
            </TableRow>
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function LateBadge({ row }: { row: TimesheetRow }) {
  const r = row.record;
  if (!r?.actualIn) return <span className="text-muted-foreground">—</span>;
  switch (r.lateTreatment) {
    case "within_grace":
      return <Badge>{r.lateMinutes} min, grace</Badge>;
    case "waived":
      return <Badge tone="warning">{r.lateMinutes} min late, waived</Badge>;
    case "deducted":
      // The pay cut is the rounded amount, not the raw minutes: 35 min late
      // costs 30 min of pay by default (Demo audit B-08). Show both so they agree.
      return <Badge tone="danger">{r.lateMinutes} min late, {r.lateCutMinutes} min unpaid</Badge>;
    default:
      return <Badge tone="positive">On time</Badge>;
  }
}

function RowAction({
  row,
  returnTo,
  live,
  canBackdate,
  canEdit,
}: {
  row: TimesheetRow;
  returnTo: string;
  live: boolean;
  /** May type a time for a shift with nothing recorded yet. */
  canBackdate: boolean;
  /** May change a time already on record. */
  canEdit: boolean;
}) {
  const r = row.record;
  const enterLink = `/app/timesheets/${row.shiftId}?returnTo=${encodeURIComponent(returnTo)}`;
  if (r?.actualIn && r.actualOut && r.autoCheckedOut) {
    // Closed by auto checkout: paid to the scheduled end only (B-04). The
    // real time goes in through a regularisation correction.
    return (
      <Link href={`/app/regularisation/new?shift=${row.shiftId}`} className="text-xs font-medium text-[var(--amber)] hover:underline">
        Auto checked out · correct
      </Link>
    );
  }
  if (r?.actualIn && r.actualOut) {
    // Done, but still correctable: changing an existing time needs
    // timesheets.edit and a reason, kept in the audit trail.
    return (
      <div className="flex items-center justify-end gap-2">
        <span className="text-xs text-muted-foreground">Done</span>
        {canEdit ? (
          <Button asChild size="sm" variant="ghost">
            <Link href={enterLink}>Edit</Link>
          </Button>
        ) : null}
      </div>
    );
  }
  if (r?.status === "missed") {
    return canBackdate ? (
      <Button asChild size="sm" variant="outline">
        <Link href={enterLink}>Enter time</Link>
      </Button>
    ) : null;
  }
  // "Now" only makes sense on the shift's own day (or the morning after a
  // night shift, or still within the check-in window). Any other case is a
  // typed entry.
  if (!live) {
    return canBackdate ? (
      <Button asChild size="sm" variant="outline">
        <Link href={enterLink}>Enter time</Link>
      </Button>
    ) : null;
  }
  const action = r?.actualIn ? checkOutAction.bind(null, row.shiftId) : checkInAction.bind(null, row.shiftId);
  return (
    <div className="flex items-center justify-end gap-2">
      <form action={action} className="inline">
        <input type="hidden" name="returnTo" value={returnTo} />
        <Button type="submit" size="sm" variant={r?.actualIn ? "outline" : "default"}>
          {r?.actualIn ? <LogOut /> : <LogIn />}
          {r?.actualIn ? "Check out" : "Check in"}
        </Button>
      </form>
      {/* Reception often writes the time down and keys it in later —
          offered next to "now" even while the shift is still live. */}
      {canBackdate ? (
        <Button asChild size="sm" variant="ghost">
          <Link href={enterLink}>Type a time</Link>
        </Button>
      ) : null}
    </div>
  );
}
