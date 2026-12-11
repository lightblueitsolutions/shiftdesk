import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight, Download, Lock, LockOpen, RefreshCw } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { todayIn } from "@/lib/dates";
import { listActiveBranches } from "@/lib/schedule/data";
import { calculateAction, generateReportAction, reopenAction } from "@/lib/wage/actions";
import { getPeriod } from "@/lib/wage/data";
import { hours, monthLabel, rupees as rupeesBase } from "@/lib/wage/format";

export const instant = false;

export const metadata: Metadata = { title: "Wage & Fee" };

function shiftMonth(month: string, by: number) {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}

export default async function WagePage({ searchParams }: PageProps<"/app/wage">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "wage.view")) return <AccessDenied />;
  const rupees = (v: number) => rupeesBase(v, user.entity.currencyCode);

  const params = await searchParams;
  const month =
    typeof params.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(params.month)
      ? params.month
      : todayIn(user.entity.timezone).slice(0, 7);
  const [branches, globalBranchId] = await Promise.all([listActiveBranches(), getActiveSelectedBranchId()]);
  // Wage has no "All branches" view — a period is always calculated per
  // branch — so an unset top-bar selector falls back to the first branch
  // rather than leaving the page with nothing to show.
  const branchId =
    typeof params.branch === "string" && branches.some((b) => b.id === params.branch)
      ? params.branch
      : (globalBranchId ?? branches[0]?.id ?? null);
  const notice = typeof params.notice === "string" ? params.notice : null;
  const canManage = can(user, "wage.manage");

  if (!branchId) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Wage & Fee" />
        <EmptyState title="No branches" description="Add a branch first." />
      </div>
    );
  }

  const period = await getPeriod(branchId, month);
  const locked = period.status === "locked";
  const qs = (m: string) => `/app/wage?branch=${branchId}&month=${m}`;
  const hidden = (
    <>
      <input type="hidden" name="branch" value={branchId} />
      <input type="hidden" name="month" value={month} />
    </>
  );
  const total = period.rows.reduce(
    (t, r) => ({ gross: t.gross + r.grossTotal, tds: t.tds + r.tds, credited: t.credited + r.credited }),
    { gross: 0, tds: 0, credited: 0 },
  );

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader
        title="Wage & Fee"
        description="Professional fees under section 194J: effective hours × the doctor's rate at the branch, plus incentives and other heads, less TDS."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Previous month">
            <Link href={qs(shiftMonth(month, -1))}>
              <ChevronLeft />
            </Link>
          </Button>
          <span className="min-w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
          <Button asChild variant="outline" size="icon" aria-label="Next month">
            <Link href={qs(shiftMonth(month, 1))}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        {branches.length > 1 ? (
          <form method="get" action="/app/wage" className="flex items-center gap-2">
            <input type="hidden" name="month" value={month} />
            <Select name="branch" defaultValue={branchId} className="w-44" aria-label="Branch">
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
        {locked ? <Badge tone="positive">Report generated · locked</Badge> : period.status === "open" ? <Badge tone="warning">Draft</Badge> : null}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {canManage && !locked ? (
            <>
              <form action={calculateAction}>
                {hidden}
                <Button type="submit" variant="outline">
                  <RefreshCw />
                  {period.status === "none" ? "Calculate" : "Recalculate"}
                </Button>
              </form>
              {period.status === "open" ? (
                <form action={generateReportAction}>
                  {hidden}
                  <Button type="submit">
                    <Lock />
                    Generate report and lock
                  </Button>
                </form>
              ) : null}
            </>
          ) : null}
          {canManage && locked ? (
            <form action={reopenAction}>
              {hidden}
              <Button type="submit" variant="outline">
                <LockOpen />
                Reopen month
              </Button>
            </form>
          ) : null}
          {period.rows.length ? (
            <Button asChild variant="outline">
              <a href={`/app/wage/export?branch=${branchId}&month=${month}`}>
                <Download />
                CSV
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      {notice ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      {period.rows.length === 0 ? (
        <EmptyState
          title={period.status === "none" ? "Not calculated yet" : "No doctors with shifts this month"}
          description={
            period.status === "none"
              ? "Calculate to turn this month's effective attendance into fees. You can recalculate until the report is generated."
              : "Only doctors with fee calculation turned on and rostered at this branch appear here."
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Doctor</TableHead>
              <TableHead className="text-right">Days</TableHead>
              <TableHead className="text-right">Regular</TableHead>
              <TableHead className="text-right">OT</TableHead>
              <TableHead className="text-right">Lates W/D</TableHead>
              <TableHead className="text-right">Consult. fee</TableHead>
              <TableHead className="text-right">Incentives</TableHead>
              <TableHead className="text-right">Other</TableHead>
              <TableHead className="text-right">Gross</TableHead>
              <TableHead className="text-right">TDS</TableHead>
              <TableHead className="text-right">Credited</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {period.rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/app/wage/${r.id}`} className="font-medium underline-offset-4 hover:underline">
                    {r.doctorName}
                  </Link>
                  {r.workableDays === 0 ? (
                    // BUG-02: zeroed on recalculation; any manual adjustments are kept.
                    <div className="text-xs text-muted-foreground">No qualifying shifts this month</div>
                  ) : r.hourlyRate === 0 ? (
                    <div className="text-xs text-destructive">No hourly rate set</div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">
                  {r.daysWorked}/{r.workableDays}
                </TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{hours(r.regularMinutes)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{hours(r.otMinutes)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">
                  {r.latesWaived}/{r.latesDeducted}
                </TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.professionalFee)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums" title={r.incentives.map((i) => `${i.label}: ${rupees(i.amount)}`).join("\n") || undefined}>
                  {rupees(r.incentivesTotal)}
                </TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.otherHeads + r.bonus - r.adhocDeduction)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.grossTotal)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.tds)}</TableCell>
                <TableCell className="text-right font-medium font-mono text-[13px] tabular-nums">{rupees(r.credited)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="font-medium">
              <TableCell colSpan={8}>Total</TableCell>
              <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(total.gross)}</TableCell>
              <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(total.tds)}</TableCell>
              <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(total.credited)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      )}
    </div>
  );
}
