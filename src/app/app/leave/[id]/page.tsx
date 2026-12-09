import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, ChevronLeft, Undo2, X } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { LeaveStatusBadge, leaveDates } from "@/components/leave/leave-status";
import { Button } from "@/components/ui/button";
import { ConfirmFormButton } from "@/components/ui/confirm-form-button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { can, canSelf, getCurrentUser } from "@/lib/auth/session";
import { formatDay } from "@/lib/dates";
import { approveLeaveAction, rejectLeaveAction, withdrawLeaveAction } from "@/lib/leave/actions";
import { casualDaysUsed, getLeave, leaveConflicts, listLeaveDoctors } from "@/lib/leave/data";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata: Metadata = { title: "Leave request" };

export default async function LeaveDetailPage({ params, searchParams }: PageProps<"/app/leave/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!canSelf(user, "self.leave")) return <AccessDenied />;

  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const leave = await getLeave(id);
  if (!leave) notFound();

  const supabase = await createClient();
  const { data: step } = await supabase.rpc("leave_step", { p_request_id: leave.id });
  const canDecide = step === "first" || step === "final";
  // withdraw_leave lets the doctor and leave managers withdraw; it re-checks.
  const canWithdraw = leave.doctorId === user.doctorId || can(user, "leave.approve");
  const months = [...new Set(leave.dates.map((d) => d.slice(0, 7)))];
  const [doctors, used, conflicts] = await Promise.all([
    listLeaveDoctors(),
    leave.typeCode === "casual"
      ? Promise.all(months.map(async (m) => [m, await casualDaysUsed(leave.doctorId, m)] as const))
      : Promise.resolve([] as (readonly [string, number])[]),
    leave.status === "pending" ? leaveConflicts(leave.doctorId, leave.dates) : Promise.resolve([]),
  ]);
  // Filed after the first leave day: the approver should see that plainly (B-13).
  const filedOn = new Date(leave.createdAt).toLocaleDateString("en-CA", { timeZone: user.entity.timezone });
  const retroactive = leave.dates.length > 0 && leave.dates[0] < filedOn;
  const quota = doctors.find((d) => d.id === leave.doctorId)?.quota ?? 0;
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: user.entity.timezone });
  const monthName = (m: string) =>
    new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link href="/app/leave" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        Leave Requests
      </Link>
      <PageHeader title={leave.doctorName} description={`${leave.typeName} · ${leave.daysCount} day${leave.daysCount === 1 ? "" : "s"}`} />

      {typeof notice === "string" ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {notice}
        </p>
      ) : null}

      <Card>
        <CardContent className="grid gap-4 pt-6 text-sm sm:grid-cols-2">
          <div>
            <div className="text-muted-foreground">Status</div>
            <div className="mt-1 flex items-center gap-2">
              <LeaveStatusBadge status={leave.status} />
              {leave.overQuota ? <Badge tone="danger">Over quota</Badge> : null}
              {leave.autoApproved ? <Badge>Auto-approved</Badge> : null}
              {retroactive ? <Badge tone="warning">Filed after the date</Badge> : null}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Dates</div>
            <div className="mt-1 font-medium">{leaveDates(leave.dates)}</div>
          </div>
          {conflicts.length ? (
            <div className="sm:col-span-2 rounded-md bg-[var(--amber-bg)] px-3 py-2 text-[var(--amber)]">
              <div className="font-medium">Check before deciding</div>
              <ul className="mt-1 list-disc pl-5">
                {conflicts.map((c) => (
                  <li key={c.date}>
                    {formatDay(c.date)}: {c.kind === "worked" ? "already worked (there is a check-in)" : "no shift rostered"}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <div className="text-muted-foreground">Reason</div>
            <div className="mt-1">{leave.reason ?? "—"}</div>
          </div>
          {used.length ? (
            <div className="sm:col-span-2">
              <div className="text-muted-foreground">Casual Leave quota</div>
              <ul className="mt-1">
                {used.map(([m, n]) => (
                  <li key={m}>
                    {monthName(m)}: {n} of {quota} day{quota === 1 ? "" : "s"} pending or approved
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div>
            <div className="text-muted-foreground">Filed</div>
            <div className="mt-1">{fmt(leave.createdAt)}</div>
          </div>
          {leave.firstApprovedAt ? (
            <div className="sm:col-span-2">
              <div className="text-muted-foreground">First approval</div>
              <div className="mt-1">
                {fmt(leave.firstApprovedAt)}
                {leave.firstApproverName ? ` by ${leave.firstApproverName}` : ""}
                {leave.status === "pending" ? " · waiting for the second approver" : ""}
              </div>
            </div>
          ) : null}
          {leave.decidedAt ? (
            <div>
              <div className="text-muted-foreground">Decided</div>
              <div className="mt-1">
                {fmt(leave.decidedAt)}
                {leave.approverName ? ` by ${leave.approverName}` : leave.autoApproved ? " automatically" : ""}
              </div>
            </div>
          ) : null}
          {leave.decisionNote ? (
            <div className="sm:col-span-2">
              <div className="text-muted-foreground">Note</div>
              <div className="mt-1">{leave.decisionNote}</div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {canDecide ? (
        <form className="flex flex-col gap-3">
          <label htmlFor="note" className="text-sm font-medium">
            Note to the doctor (optional)
          </label>
          <Textarea id="note" name="note" rows={2} maxLength={500} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {canWithdraw ? (
              <ConfirmFormButton formAction={withdrawLeaveAction.bind(null, leave.id)} variant="ghost" className="sm:mr-auto" confirmLabel="Click again to withdraw">
                <Undo2 />
                Withdraw
              </ConfirmFormButton>
            ) : null}
            <ConfirmFormButton formAction={rejectLeaveAction.bind(null, leave.id)} variant="outline" className="text-destructive hover:text-destructive" confirmLabel="Click again to reject">
              <X />
              Reject
            </ConfirmFormButton>
            <Button formAction={approveLeaveAction.bind(null, leave.id)}>
              <Check />
              {step === "first" ? "Approve (1 of 2)" : "Approve"}
            </Button>
          </div>
          {step === "first" ? (
            <p className="text-sm text-muted-foreground">
              This branch uses two approvers. Your approval passes the request to the second approver.
            </p>
          ) : null}
        </form>
      ) : null}

      {!canDecide && canWithdraw && leave.status === "pending" ? (
        <form action={withdrawLeaveAction.bind(null, leave.id)} className="flex justify-end">
          <ConfirmFormButton variant="outline" confirmLabel="Click again to withdraw">
            <Undo2 />
            Withdraw
          </ConfirmFormButton>
        </form>
      ) : null}

      {canWithdraw && leave.status === "approved" ? (
        <form action={withdrawLeaveAction.bind(null, leave.id)} className="flex justify-end">
          <ConfirmFormButton variant="outline" confirmLabel="Click again: the days go back on the roster">
            <Undo2 />
            Withdraw approved leave
          </ConfirmFormButton>
        </form>
      ) : null}
    </div>
  );
}
