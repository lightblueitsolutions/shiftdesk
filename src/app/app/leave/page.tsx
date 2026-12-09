import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { LeaveStatusBadge, leaveDates } from "@/components/leave/leave-status";
import { Button } from "@/components/ui/button";
import { Pager, pageParam } from "@/components/ui/pager";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { canSelf, getCurrentUser } from "@/lib/auth/session";
import { listLeave, type LeaveStatus } from "@/lib/leave/data";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "Leave" };

const TABS: { value: LeaveStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "all", label: "All" },
];

export default async function LeavePage({ searchParams }: PageProps<"/app/leave">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!canSelf(user, "self.leave")) return <AccessDenied />;

  const params = await searchParams;
  const status = TABS.some((t) => t.value === params.status) ? (params.status as LeaveStatus | "all") : "pending";
  const page = pageParam(params.page);
  const { rows, more } = await listLeave(status === "all" ? null : status, null, page);
  const canFile = canSelf(user, "self.leave.apply");
  const pageHref = (p: number) => `/app/leave?status=${status}${p > 1 ? `&page=${p}` : ""}`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="Leave Requests"
        description="Casual and Emergency Leave are both unpaid. Over-quota requests are flagged and always need a decision."
        actions={
          canFile ? (
            <Button asChild>
              <Link href="/app/leave/new">
                <Plus />
                Apply for leave
              </Link>
            </Button>
          ) : null
        }
      />
      <nav aria-label="Status" className="flex gap-6 border-b">
        {TABS.map((t) => (
          <Link
            key={t.value}
            href={`/app/leave?status=${t.value}`}
            aria-current={status === t.value ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
              status === t.value
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <EmptyState
          title={page > 1 ? "No more requests" : status === "pending" ? "Nothing waiting" : "No requests"}
          description={status === "pending" ? "New leave requests appear here for a decision." : "No leave requests match this filter."}
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Doctor</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Dates</TableHead>
              <TableHead className="text-right">Days</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Filed</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/app/leave/${r.id}`} className="font-medium underline-offset-4 hover:underline">
                    {r.doctorName}
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    {r.typeName}
                    {r.overQuota ? <Badge tone="danger">Over quota</Badge> : null}
                  </span>
                </TableCell>
                <TableCell>{leaveDates(r.dates)}</TableCell>
                <TableCell className="text-right font-mono text-[13px] tabular-nums">{r.daysCount}</TableCell>
                <TableCell>
                  <LeaveStatusBadge status={r.status} />
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {new Date(r.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: user.entity.timezone })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Pager page={page} more={more} href={pageHref} />
    </div>
  );
}
