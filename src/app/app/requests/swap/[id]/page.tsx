import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, ChevronLeft, Undo2, X } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Notice, SwapBadge, shiftLabel } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { can, getCurrentUser } from "@/lib/auth/session";
import {
  acceptSwapAction,
  approveSwapAction,
  declineSwapAction,
  rejectSwapAction,
  withdrawSwapAction,
} from "@/lib/requests/actions";
import { getSwap } from "@/lib/requests/data";

export const instant = false;

export const metadata: Metadata = { title: "Swap" };

export default async function SwapPage({ params, searchParams }: PageProps<"/app/requests/swap/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "requests.view")) return <AccessDenied />;
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const w = await getSwap(id);
  if (!w) notFound();
  const canManage = can(user, "requests.manage");
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: user.entity.timezone });
  const pending = w.status === "pending_counterparty" || w.status === "pending_approver";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link href="/app/requests" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        Shift Swap & Offer
      </Link>
      <PageHeader title={`${w.requester.doctorName} ⇄ ${w.counterpartyName}`} description={`Raised ${fmt(w.createdAt)}`} />
      <Notice text={notice} />
      <Card>
        <CardContent className="grid gap-4 pt-6 text-sm sm:grid-cols-2">
          <div>
            <div className="text-muted-foreground">Status</div>
            <div className="mt-1">
              <SwapBadge status={w.status} />
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">{pending ? "Expires" : "Expiry was"}</div>
            <div className="mt-1">{fmt(w.expiresAt)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">{w.counterpartyName} takes</div>
            <div className="mt-1 font-medium">{shiftLabel(w.requester, false)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">{w.requester.doctorName} takes</div>
            <div className="mt-1 font-medium">{w.counterpartyShift ? shiftLabel(w.counterpartyShift, false) : "Nothing: cover only"}</div>
          </div>
          {w.note ? (
            <div className="sm:col-span-2">
              <div className="text-muted-foreground">Note</div>
              <div className="mt-1">{w.note}</div>
            </div>
          ) : null}
          {w.rejectionReason ? (
            <div className="sm:col-span-2">
              <div className="text-muted-foreground">Reason</div>
              <div className="mt-1">{w.rejectionReason}</div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {canManage && pending ? (
        <form className="flex flex-col gap-3">
          <label htmlFor="reason" className="text-sm font-medium">
            Reason (optional, shown when declined or rejected)
          </label>
          <Textarea id="reason" name="reason" rows={2} maxLength={500} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button formAction={withdrawSwapAction.bind(null, w.id)} variant="ghost" className="sm:mr-auto">
              <Undo2 />
              Withdraw
            </Button>
            {w.status === "pending_counterparty" ? (
              <>
                <Button formAction={declineSwapAction.bind(null, w.id)} variant="outline" className="text-destructive hover:text-destructive">
                  <X />
                  {w.counterpartyName} declined
                </Button>
                <Button formAction={acceptSwapAction.bind(null, w.id)}>
                  <Check />
                  {w.counterpartyName} accepted
                </Button>
              </>
            ) : (
              <>
                <Button formAction={rejectSwapAction.bind(null, w.id)} variant="outline" className="text-destructive hover:text-destructive">
                  <X />
                  Reject
                </Button>
                <Button formAction={approveSwapAction.bind(null, w.id)}>
                  <Check />
                  Approve swap
                </Button>
              </>
            )}
          </div>
        </form>
      ) : null}
    </div>
  );
}
