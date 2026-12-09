import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftRight, Megaphone } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Notice, OfferBadge, SwapBadge, shiftLabel } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Pager, pageParam } from "@/components/ui/pager";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { listOffers, listSwaps, requestSettings } from "@/lib/requests/data";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "Shift Swap & Offer" };

export default async function RequestsPage({ searchParams }: PageProps<"/app/requests">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "requests.view")) return <AccessDenied />;

  const params = await searchParams;
  const view = params.view === "offers" ? "offers" : "swaps";
  const history = params.show === "all";
  const page = pageParam(params.page);
  const [settings, branchId] = await Promise.all([requestSettings(user.entity.id), getActiveSelectedBranchId()]);
  const canManage = can(user, "requests.manage");
  const [{ rows: swaps, more: moreSwaps }, { rows: offers, more: moreOffers }] = await Promise.all([
    view === "swaps" ? listSwaps(!history, page, branchId) : Promise.resolve({ rows: [], more: false }),
    view === "offers" ? listOffers(!history, page, branchId) : Promise.resolve({ rows: [], more: false }),
  ]);
  const pageHref = (p: number) => `/app/requests?view=${view}${history ? "&show=all" : ""}${p > 1 ? `&page=${p}` : ""}`;

  const tab = (v: string, label: string) => (
    <Link
      href={`/app/requests?view=${v}${history ? "&show=all" : ""}`}
      aria-current={view === v ? "page" : undefined}
      className={cn(
        "-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
        view === v ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  const fmt = (iso: string) =>
    new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: user.entity.timezone });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="Shift Swap & Offer"
        description="Permanent doctors exchange shifts, or hand one to whoever claims it first. Every change goes through the roster's double-booking check."
        actions={
          canManage ? (
            <>
              {settings.swapEnabled ? (
                <Button asChild variant="outline">
                  <Link href="/app/requests/swap/new">
                    <ArrowLeftRight />
                    Raise a swap
                  </Link>
                </Button>
              ) : null}
              {settings.offerEnabled ? (
                <Button asChild>
                  <Link href="/app/requests/offer/new">
                    <Megaphone />
                    Offer a shift
                  </Link>
                </Button>
              ) : null}
            </>
          ) : null
        }
      />
      {!settings.swapEnabled || !settings.offerEnabled ? (
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          {!settings.swapEnabled && !settings.offerEnabled
            ? "Shift swaps and open offers are both switched off."
            : !settings.swapEnabled
              ? "Shift swaps are switched off."
              : "Open shift offers are switched off."}{" "}
          {can(user, "settings.organisation.manage") ? (
            <Link href="/app/settings?tab=requests" className="font-medium text-primary underline-offset-4 hover:underline">
              Change in Settings
            </Link>
          ) : null}
        </p>
      ) : null}
      <Notice text={params.notice} />
      <div className="flex items-end justify-between gap-4 border-b">
        <nav aria-label="Request type" className="flex gap-6">
          {tab("swaps", "Swaps")}
          {tab("offers", "Open shifts")}
        </nav>
        <Link
          href={`/app/requests?view=${view}${history ? "" : "&show=all"}`}
          className="pb-2 text-sm text-muted-foreground hover:text-foreground"
        >
          {history ? "Show pending only" : "Show history"}
        </Link>
      </div>

      {view === "swaps" ? (
        swaps.length === 0 ? (
          <EmptyState title={page > 1 ? "No more swaps" : history ? "No swaps yet" : "No pending swaps"} description="A swap raised for a doctor appears here until it is decided or expires." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Shift</TableHead>
                <TableHead>Taken by</TableHead>
                <TableHead>In return</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Expires</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {swaps.map((w) => (
                <TableRow key={w.id}>
                  <TableCell>
                    <Link href={`/app/requests/swap/${w.id}`} className="font-medium underline-offset-4 hover:underline">
                      {shiftLabel(w.requester)}
                    </Link>
                  </TableCell>
                  <TableCell>{w.counterpartyName}</TableCell>
                  <TableCell className="text-muted-foreground">{w.counterpartyShift ? shiftLabel(w.counterpartyShift, false) : "Cover only"}</TableCell>
                  <TableCell>
                    <SwapBadge status={w.status} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{fmt(w.expiresAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      ) : null}
      {view === "swaps" ? <Pager page={page} more={moreSwaps} href={pageHref} /> : null}

      {view === "offers" ? (
        offers.length === 0 ? (
          <EmptyState title={page > 1 ? "No more offers" : history ? "No offers yet" : "No open shifts"} description="An offered shift appears here until it is confirmed, withdrawn or starts." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Shift</TableHead>
                <TableHead>Claims</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Posted</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {offers.map((o) => (
                <TableRow key={o.id}>
                  <TableCell>
                    <Link href={`/app/requests/offer/${o.id}`} className="font-medium underline-offset-4 hover:underline">
                      {shiftLabel(o.shift)}
                    </Link>
                  </TableCell>
                  <TableCell>{o.claims.length ? (o.claims.find((c) => c.status === "won")?.name ?? `${o.claims.length}`) : "None yet"}</TableCell>
                  <TableCell>
                    <OfferBadge status={o.status} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{fmt(o.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )
      ) : null}
      {view === "offers" ? <Pager page={page} more={moreOffers} href={pageHref} /> : null}
    </div>
  );
}
