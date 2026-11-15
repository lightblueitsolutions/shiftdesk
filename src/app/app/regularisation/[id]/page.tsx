import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, ChevronLeft, Undo2, X } from "lucide-react";

import { clock, RegStatusBadge } from "@/components/regularisation/status";
import { Notice } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, formatTime } from "@/lib/dates";
import {
  approveRegularisationAction,
  rejectRegularisationAction,
  withdrawRegularisationAction,
} from "@/lib/regularisation/actions";
import { getRegularisation } from "@/lib/regularisation/data";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata: Metadata = { title: "Regularisation" };

export default async function RegularisationDetailPage({ params, searchParams }: PageProps<"/app/regularisation/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await getRegularisation(id);
  if (!r) notFound();

  const supabase = await createClient();
  const { data: step } = await supabase.rpc("regularisation_step", { p_request_id: r.id });
  const canDecide = step === "first" || step === "final";
  const own = r.doctorId === user.doctorId;
  const tz = user.entity.timezone;
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link href="/app/regularisation" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        Regularisation
      </Link>
      <PageHeader title={r.doctorName} description={`${r.shiftDate ? formatDay(r.shiftDate) : ""}${r.branchName ? ` · ${r.branchName}` : ""}`} />
      <Notice text={notice} />

      <Card>
        <CardContent className="grid gap-4 pt-6 text-sm sm:grid-cols-2">
          <div>
            <div className="text-muted-foreground">Status</div>
            <div className="mt-1">
              <RegStatusBadge status={r.status} />
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Submitted</div>
            <div className="mt-1">{fmt(r.createdAt)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Scheduled</div>
            <div className="mt-1 tabular-nums">
              {formatTime(r.scheduledStart)}–{formatTime(r.scheduledEnd)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Times worked (as submitted)</div>
            <div className="mt-1 font-medium tabular-nums">
              {clock(r.submittedIn, tz)}–{clock(r.submittedOut, tz)}
            </div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-muted-foreground">Reason</div>
            <div className="mt-1">{r.reason}</div>
          </div>
          {r.firstApprovedAt ? (
            <div className="sm:col-span-2">
              <div className="text-muted-foreground">First approval</div>
              <div className="mt-1">
                {fmt(r.firstApprovedAt)}
                {r.firstApproverName ? ` by ${r.firstApproverName}` : ""}
                {r.status === "pending" ? " · waiting for the second approver" : ""}
              </div>
            </div>
          ) : null}
          {r.decidedAt ? (
            <div className="sm:col-span-2">
              <div className="text-muted-foreground">Decided</div>
              <div className="mt-1">
                {fmt(r.decidedAt)}
                {r.approverName ? ` by ${r.approverName}` : ""}
                {r.decisionNote ? ` · ${r.decisionNote}` : ""}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {r.status === "pending" && canDecide ? (
        <form className="flex flex-col gap-3">
          <label htmlFor="note" className="text-sm font-medium">
            Note to the doctor (optional)
          </label>
          <Textarea id="note" name="note" rows={2} maxLength={500} />
          <p className="text-sm text-muted-foreground">
            {step === "first"
              ? "This branch uses two approvers. Your approval passes the request to the second approver; nothing is paid until they approve."
              : "Approving makes the submitted times the actual check-in and check-out. Pay is then worked out with the usual round-off bands and late waiver."}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button formAction={rejectRegularisationAction.bind(null, r.id)} variant="outline" className="text-destructive hover:text-destructive">
              <X />
              Reject
            </Button>
            <Button formAction={approveRegularisationAction.bind(null, r.id)}>
              <Check />
              {step === "first" ? "Approve (1 of 2)" : "Approve"}
            </Button>
          </div>
        </form>
      ) : null}

      {r.status === "pending" && own && !canDecide ? (
        <form action={withdrawRegularisationAction.bind(null, r.id)} className="flex justify-end">
          <Button type="submit" variant="outline">
            <Undo2 />
            Withdraw
          </Button>
        </form>
      ) : null}
      {r.status === "pending" && !own && !canDecide && can(user, "timesheets.view") ? (
        <p className="text-sm text-muted-foreground">
          {r.firstApprovedAt ? "Waiting for the second approver." : "An approver for this doctor\u2019s branch decides this request."}
        </p>
      ) : null}
    </div>
  );
}
