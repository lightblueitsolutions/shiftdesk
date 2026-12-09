import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download, FileSpreadsheet, Sigma } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, todayIn } from "@/lib/dates";
import { buildReport, MAX_DAYS, REPORTS } from "@/lib/reports/data";
import { readReportParams, reportQuery } from "@/lib/reports/params";
import { listActiveBranches } from "@/lib/schedule/data";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/app/reports">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "reports.view")) return <AccessDenied />;

  const today = todayIn(user.entity.timezone);
  const branches = await listActiveBranches();
  const scope = readReportParams(await searchParams, today, branches.map((b) => b.id));
  const meta = REPORTS.find((r) => r.key === scope.report)!;
  const table = await buildReport(scope.report, scope, today);

  // Column totals for the numeric columns, where adding them up means something.
  const summable = scope.report !== "seventh-day" && scope.report !== "leave";
  const totals = summable
    ? table.numeric.map((n, i) =>
        n ? Math.round(table.rows.reduce((t, r) => t + (typeof r[i] === "number" ? (r[i] as number) : 0), 0) * 100) / 100 : null,
      )
    : null;

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader
        title="Reports"
        description="Built from the roster, attendance and leave already in ShiftDesk. Pick a report, a branch and a date range."
        actions={
          <div className="flex gap-2">
            {can(user, "wage.view") ? (
              <>
                <Button asChild variant="outline">
                  <Link href="/app/wage/payroll">
                    <FileSpreadsheet />
                    Payroll Export
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/app/wage/ytd">
                    <Sigma />
                    YTD Summary
                  </Link>
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <nav className="flex flex-wrap gap-x-5 gap-y-2 border-b" aria-label="Reports">
        {REPORTS.map((r) => (
          <Link
            key={r.key}
            href={`/app/reports?${reportQuery({ ...scope, report: r.key })}`}
            aria-current={r.key === scope.report ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
              r.key === scope.report
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {r.title}
          </Link>
        ))}
      </nav>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 text-sm">
        <input type="hidden" name="report" value={scope.report} />
        <label className="flex flex-col gap-1">
          <span className="font-medium">Branch</span>
          <Select name="branch" defaultValue={scope.branchId ?? ""} className="w-48">
            <option value="">All my branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">From</span>
          <Input type="date" name="from" defaultValue={scope.from} className="w-40" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">To</span>
          <Input type="date" name="to" defaultValue={scope.to} className="w-40" />
        </label>
        <Button type="submit">Show</Button>
        <Button asChild variant="outline" className="ml-auto">
          <a href={`/app/reports/export?${reportQuery(scope)}`}>
            <Download />
            Download CSV
          </a>
        </Button>
      </form>

      <div>
        <h2 className="text-base font-semibold">{meta.title}</h2>
        <p className="text-sm text-muted-foreground">
          {meta.description} {formatDay(scope.from)} to {formatDay(scope.to)}.
          {scope.clipped ? ` A report covers at most ${MAX_DAYS} days, so the range was shortened.` : ""}
        </p>
      </div>

      {table.rows.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                {table.columns.map((c, i) => (
                  <TableHead key={c} className={cn(table.numeric[i] && "text-right")}>
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.rows.map((row, r) => (
                <TableRow key={r}>
                  {row.map((v, i) => (
                    <TableCell key={i} className={cn(table.numeric[i] && "text-right font-mono text-[13px] tabular-nums", i === 0 && "font-medium")}>
                      {typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDay(v) : v}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              {totals && table.rows.length > 1 ? (
                <TableRow className="bg-muted/50 font-semibold">
                  {totals.map((t, i) => (
                    <TableCell key={i} className={cn(table.numeric[i] && "text-right font-mono text-[13px] tabular-nums")}>
                      {i === 0 ? "Total" : (t ?? "")}
                    </TableCell>
                  ))}
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          title="Nothing in this range"
          description={
            scope.report === "seventh-day"
              ? "No doctor is rostered seven days in a row in this range."
              : "There is no roster or attendance for these filters. Try a wider range or another branch."
          }
        />
      )}
    </div>
  );
}
