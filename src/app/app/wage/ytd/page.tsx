import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { listActiveBranches } from "@/lib/schedule/data";
import { financialYear, ytdSummary } from "@/lib/wage/data";
import { listIncentiveTypes } from "@/lib/wage/incentives";
import { rupees as rupeesBase } from "@/lib/wage/format";

export const instant = false;

export const metadata: Metadata = { title: "YTD Summary" };

export default async function YtdPage({ searchParams }: PageProps<"/app/wage/ytd">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "wage.view")) return <AccessDenied />;
  const rupees = (v: number) => rupeesBase(v, user.entity.currencyCode);

  const params = await searchParams;
  const today = todayIn(user.entity.timezone);
  const current = Number(financialYear(today.slice(0, 7)).start.slice(0, 4));
  const fyStart = typeof params.fy === "string" && /^\d{4}$/.test(params.fy) ? Number(params.fy) : current;
  const fy = financialYear(`${fyStart}-04`);
  const branches = await listActiveBranches();
  const branchId = typeof params.branch === "string" && branches.some((b) => b.id === params.branch) ? params.branch : null;
  const [{ rows, incentiveTypes }, catalogue] = await Promise.all([ytdSummary(`${fyStart}-04`, branchId), listIncentiveTypes()]);
  // Head each column with the type's current name; fall back to the name it was paid under.
  const names = new Map(catalogue.map((t) => [t.id, t.name]));
  const incentiveCols = incentiveTypes.map((t) => ({ id: t.id, label: names.get(t.id) ?? t.label }));
  const total = rows.reduce(
    (t, r) => ({ p: t.p + r.professional, o: t.o + r.otherHeads, tds: t.tds + r.tds, net: t.net + r.net }),
    { p: 0, o: 0, tds: 0, net: 0 },
  );
  const incentiveTotal = (id: string) => rows.reduce((t, r) => t + (r.incentives[id] ?? 0), 0);
  const href = (y: number) => `/app/wage/ytd?fy=${y}${branchId ? `&branch=${branchId}` : ""}`;

  return (
    <div className="flex w-full flex-col gap-5">
      <PageHeader
        title="YTD Summary"
        description="Consultation fees, each incentive, TDS and net paid per doctor for the financial year (April to March). Only months whose fee report has been generated and locked are counted."
      />
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <Button asChild variant="outline" size="icon" aria-label="Previous year">
            <Link href={href(fyStart - 1)}>
              <ChevronLeft />
            </Link>
          </Button>
          <span className="min-w-28 text-center text-sm font-medium">{fy.label}</span>
          <Button asChild variant="outline" size="icon" aria-label="Next year" disabled={fyStart >= current}>
            <Link href={href(Math.min(current, fyStart + 1))}>
              <ChevronRight />
            </Link>
          </Button>
        </div>
        <form method="get" className="flex items-center gap-2">
          <input type="hidden" name="fy" value={fyStart} />
          <Select name="branch" defaultValue={branchId ?? ""} className="w-48" aria-label="Branch">
            <option value="">All my branches</option>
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
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Doctor</TableHead>
                <TableHead className="text-right">Months</TableHead>
                <TableHead className="text-right">Consultation fees</TableHead>
                {incentiveCols.map((c) => (
                  <TableHead key={c.id} className="text-right">
                    {c.label}
                  </TableHead>
                ))}
                <TableHead className="text-right">Other heads</TableHead>
                <TableHead className="text-right">TDS</TableHead>
                <TableHead className="text-right">Net paid</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.doctorId}>
                  <TableCell className="font-medium">{r.doctorName}</TableCell>
                  <TableCell className="text-right font-mono text-[13px] tabular-nums">{r.months}</TableCell>
                  <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.professional)}</TableCell>
                  {incentiveCols.map((c) => (
                    <TableCell key={c.id} className="text-right font-mono text-[13px] tabular-nums">
                      {rupees(r.incentives[c.id] ?? 0)}
                    </TableCell>
                  ))}
                  <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.otherHeads)}</TableCell>
                  <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.tds)}</TableCell>
                  <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(r.net)}</TableCell>
                </TableRow>
              ))}
              <TableRow className="bg-muted/50 font-semibold">
                <TableCell>Total</TableCell>
                <TableCell />
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(total.p)}</TableCell>
                {incentiveCols.map((c) => (
                  <TableCell key={c.id} className="text-right font-mono text-[13px] tabular-nums">
                    {rupees(incentiveTotal(c.id))}
                  </TableCell>
                ))}
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(total.o)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(total.tds)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(total.net)}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          title="No locked months yet"
          description="YTD counts a month once its fee report is generated in Wage & Fee. Generate a month's report to see it here."
        />
      )}
    </div>
  );
}
