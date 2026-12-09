import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listLeaveDoctors, listLeaveTypes } from "@/lib/leave/data";

export const instant = false;

export const metadata: Metadata = { title: "Leave Policy" };

export default async function LeavePolicyPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "leave.view") && !can(user, "leave.approve")) return <AccessDenied />;

  const [types, doctors] = await Promise.all([listLeaveTypes(), listLeaveDoctors()]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader
        title="Leave Policy"
        description="Every doctor is paid a professional fee, so all leave is unpaid: it reduces paid hours and carries no other penalty."
      />
      {/* Demo audit 2.20: the page never said who decides. */}
      <p className="text-sm text-muted-foreground">
        Who approves: the leave approvers set for the doctor&apos;s home branch in Settings → Approvals (one, or two in
        sequence). Where none are set, any approver or leave manager at that branch can decide. Nobody decides their own
        leave, and doctors set to auto-approve skip the step.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {types.map((t) => (
          <Card key={t.code}>
            <CardContent className="flex flex-col gap-2 pt-6 text-sm">
              <div className="flex items-center gap-2 text-base font-semibold">
                {t.name}
                <Badge>Unpaid</Badge>
              </div>
              <p className="text-muted-foreground">{t.description}</p>
              <ul className="list-disc pl-5">
                <li>{t.hasQuota ? "Capped per doctor, per calendar month" : "No monthly quota"}</li>
                <li>{t.minNoticeDays ? `File at least ${t.minNoticeDays} days ahead` : "Can be filed on the day"}</li>
                <li>{t.allowsRetroactive ? "Can be filed after the date" : "Cannot be filed after the date"}</li>
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Quota and auto-approval by doctor</h2>
        <p className="text-sm text-muted-foreground">Set on each doctor&apos;s profile. An over-quota request is never auto-approved.</p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Doctor</TableHead>
              <TableHead className="text-right">Casual days a month</TableHead>
              <TableHead>Auto-approve</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {doctors.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="font-medium">{d.name}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{d.quota}</TableCell>
                <TableCell>{d.autoApprove ? "Yes" : "No"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
