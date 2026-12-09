import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, ChevronLeft, MessageCircle, Undo2, X } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Notice, OfferBadge, shiftLabel } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { can, getCurrentUser } from "@/lib/auth/session";
import { brandVars, renderTemplate, shiftHours, shiftTypeName } from "@/lib/notifications/templates";
import { getEntityNotificationVars, getTemplateBody } from "@/lib/notifications/templates-data";
import { whatsAppHref } from "@/lib/phone";
import { claimOfferAction, confirmOfferAction, declineClaimAction, withdrawOfferAction } from "@/lib/requests/actions";
import { getOffer, hourlyRatesAt, permanentDoctorsAt } from "@/lib/requests/data";

export const instant = false;

export const metadata: Metadata = { title: "Open shift" };

export default async function OfferPage({ params, searchParams }: PageProps<"/app/requests/offer/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "requests.view")) return <AccessDenied />;
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const o = await getOffer(id);
  if (!o) notFound();
  const canManage = can(user, "requests.manage");
  const live = o.status === "open" || o.status === "claimed";
  const claimed = new Set(o.claims.map((c) => c.doctorId));
  const candidates = live && canManage ? (await permanentDoctorsAt(o.shift.branchId)).filter((d) => d.id !== o.shift.doctorId && !claimed.has(d.id)) : [];
  const winner = o.claims.find((c) => c.status === "won");
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: user.entity.timezone });

  const [rates, waTemplate, { entityName, payType }] =
    live && canManage && candidates.length
      ? await Promise.all([
          hourlyRatesAt(o.shift.branchId, candidates.map((c) => c.id), o.shift.date),
          getTemplateBody(user.entity.id, "whatsapp_open_shift"),
          getEntityNotificationVars(user.entity.id),
        ])
      : [new Map<string, number>(), "", { entityName: "", payType: "" }];
  const weekday = new Date(`${o.shift.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", timeZone: "UTC" });
  const dateLabel = new Date(`${o.shift.date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const waMessageFor = (rate: number | undefined) =>
    renderTemplate(waTemplate, {
      weekday,
      date: dateLabel,
      shift_name: shiftTypeName(o.shift.start),
      start_time: o.shift.start,
      end_time: o.shift.end,
      pay_rate: rate != null ? String(rate) : "—",
      total_hours: String(shiftHours(o.shift.start, o.shift.end)),
      pay_type: payType,
      ...brandVars(entityName),
    });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link href="/app/requests?view=offers" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        Open shifts
      </Link>
      <PageHeader title={shiftLabel(o.shift, false)} description={`Offered by ${o.shift.doctorName}'s roster · posted ${fmt(o.createdAt)}`} />
      <Notice text={notice} />
      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 text-sm">
          <div className="flex items-center gap-2">
            <OfferBadge status={o.status} />
            {live ? <span className="text-muted-foreground">Closes when the shift starts, {fmt(o.expiresAt)}</span> : null}
          </div>
          {o.note ? <p>{o.note}</p> : null}
          <div>
            <div className="mb-2 font-medium">Claims, in order</div>
            {o.claims.length === 0 ? (
              <p className="text-muted-foreground">No claims yet.</p>
            ) : (
              <ol className="flex flex-col gap-1.5">
                {o.claims.map((c, i) => (
                  <li key={c.doctorId} className="flex items-center gap-2">
                    <span className="w-5 text-muted-foreground tabular-nums">{i + 1}.</span>
                    {c.name}
                    {c.status === "won" ? <Badge tone="positive">First valid claim</Badge> : null}
                    {c.status === "lost" ? <Badge>Behind</Badge> : null}
                    {c.status === "withdrawn" ? <Badge>Withdrawn</Badge> : null}
                    <span className="ml-auto text-xs text-muted-foreground">{fmt(c.claimedAt)}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </CardContent>
      </Card>

      {canManage && live && candidates.length ? (
        <form action={claimOfferAction.bind(null, o.id)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1.5 text-sm">
            <span className="font-medium">Record a claim for</span>
            <Select name="doctorId" required defaultValue="">
              <option value="" disabled>
                Choose a doctor
              </option>
              {candidates.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" variant="outline">
            Record claim
          </Button>
        </form>
      ) : null}

      {canManage && live && candidates.length ? (
        <Card>
          <CardContent className="flex flex-col gap-2 pt-6 text-sm">
            <div className="font-medium">Notify a candidate by WhatsApp</div>
            <ul className="flex flex-col gap-1.5">
              {candidates.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2">
                  {d.name}
                  <Button asChild variant="outline" size="sm">
                    <a href={whatsAppHref(d.mobile, waMessageFor(rates.get(d.id)))} target="_blank" rel="noreferrer">
                      <MessageCircle />
                      WhatsApp
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {canManage && live ? (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <form action={withdrawOfferAction.bind(null, o.id)} className="sm:mr-auto">
            <Button type="submit" variant="ghost">
              <Undo2 />
              Withdraw offer
            </Button>
          </form>
          {o.status === "claimed" && winner ? (
            <>
              <form action={declineClaimAction.bind(null, o.id)}>
                <Button type="submit" variant="outline" className="w-full text-destructive hover:text-destructive">
                  <X />
                  Turn down {winner.name}
                </Button>
              </form>
              <form action={confirmOfferAction.bind(null, o.id)}>
                <Button type="submit" className="w-full">
                  <Check />
                  Confirm {winner.name}
                </Button>
              </form>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
