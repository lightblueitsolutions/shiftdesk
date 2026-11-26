import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { clock, RegStatusBadge } from "@/components/regularisation/status";
import { Notice } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Pager, pageParam } from "@/components/ui/pager";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, formatTime } from "@/lib/dates";
import { listRegularisations, type RegStatus } from "@/lib/regularisation/data";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "Regularisation" };

const TABS: { value: RegStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export default async function RegularisationPage({ searchParams }: PageProps<"/app/regularisation">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const staff = user.isEntityAdmin || user.isApprover || can(user, "timesheets.view");
  if (!staff && !user.doctorId) redirect("/app");

  const params = await searchParams;
  const status = TABS.some((t) => t.value === params.status) ? (params.status as RegStatus | "all") : "pending";
  const page = pageParam(params.page);
  // A doctor sees their own; staff see what RLS lets them.
  const { rows, more } = await listRegularisations(status === "all" ? null : status, staff ? null : user.doctorId, page);
  const tz = user.entity.timezone;
  const pageHref = (p: number) => `/app/regularisation?status=${status}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="Regularisation"
        description="A missed check-in is unpaid until it is regularised. The doctor submits the times worked; once approved, those become the actual times and the usual round-off applies."
        actions={
          user.doctorId || can(user, "timesheets.manage") ? (
            <Button asChild>
              <Link href="/app/regularisation/new">
                <Plus />
                Regularise a shift
              </Link>
            </Button>
          ) : null
        }
      />
      <Notice text={params.notice} />

      <nav className="flex gap-5 border-b" aria-label="Status">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={`/app/regularisation?status=${t.value}`}
            aria-current={status === t.value ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
              status === t.value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {rows.length ? (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Doctor</TableHead>
                <TableHead>Shift</TableHead>
                <TableHead>Scheduled</TableHead>
                {/* The times the doctor says they worked, not when they filed (B-17). */}
                <TableHead>Times claimed</TableHead>
                <TableHead>Status</TableHead>
                {status !== "pending" ? <TableHead>Decided</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    <Link href={`/app/regularisation/${r.id}`} className="hover:underline">
                      {r.doctorName}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {r.shiftDate ? formatDay(r.shiftDate) : "—"}
                    {r.branchName ? <span className="text-muted-foreground"> · {r.branchName}</span> : null}
                  </TableCell>
                  <TableCell className="font-mono text-[13px] tabular-nums">
                    {formatTime(r.scheduledStart)}–{formatTime(r.scheduledEnd)}
                  </TableCell>
                  <TableCell className="font-mono text-[13px] tabular-nums">
                    {clock(r.submittedIn, tz)}–{clock(r.submittedOut, tz)}
                  </TableCell>
                  <TableCell>
                    <RegStatusBadge status={r.status} />
                  </TableCell>
                  {status !== "pending" ? (
                    <TableCell className="text-xs">
                      {r.decidedAt ? (
                        <>
                          <div>{r.approverName ?? "—"}</div>
                          <div className="text-muted-foreground">
                            {new Date(r.decidedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: tz })}
                          </div>
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          title={page > 1 ? "No more requests" : status === "pending" ? "Nothing waiting" : "No requests"}
          description={status === "pending" ? "No regularisation is waiting for a decision." : "No regularisation requests in this list."}
        />
      )}

      <Pager page={page} more={more} href={pageHref} />
    </div>
  );
}
