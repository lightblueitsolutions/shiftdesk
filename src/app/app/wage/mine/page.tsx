import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getCurrentUser } from "@/lib/auth/session";
import { mySlips } from "@/lib/wage/data";
import { monthLabel, rupees as rupeesBase } from "@/lib/wage/format";

export const instant = false;

export const metadata: Metadata = { title: "My Payslips" };

export default async function MyPayslipsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!user.doctorId) return <AccessDenied />;
  const rupees = (v: number) => rupeesBase(v, user.entity.currencyCode);
  const slips = await mySlips(user.doctorId);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title="My Payslips"
        description="Your professional fee statements, once the month is finalised. Each one shows the year to date."
      />
      {slips.length === 0 ? (
        <EmptyState title="No payslips yet" description="A statement appears here when the branch finalises the month." />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Month</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead className="text-right">Gross</TableHead>
                <TableHead className="text-right">Credited</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {slips.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <Link href={`/app/wage/${s.id}`} className="font-medium underline-offset-4 hover:underline">
                      {monthLabel(s.month)}
                    </Link>
                  </TableCell>
                  <TableCell>{s.branchName}</TableCell>
                  <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(s.gross)}</TableCell>
                  <TableCell className="text-right font-mono text-[13px] tabular-nums">{rupees(s.net)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
