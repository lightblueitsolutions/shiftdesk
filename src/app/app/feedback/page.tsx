import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Star } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Notice } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Pager, pageParam } from "@/components/ui/pager";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { feedbackSummary, listFeedback, type FeedbackKind } from "@/lib/feedback/data";
import { cn } from "@/lib/utils";

export const instant = false;

export const metadata: Metadata = { title: "Complaints & Reviews" };

export default async function FeedbackPage({ searchParams }: PageProps<"/app/feedback">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "feedback.view")) return <AccessDenied />;

  const params = await searchParams;
  const kind: FeedbackKind | null = params.kind === "complaint" || params.kind === "review" ? params.kind : null;
  const page = pageParam(params.page);
  const branchId = await getActiveSelectedBranchId();
  const [{ rows, more }, summary] = await Promise.all([
    listFeedback(kind, null, page, branchId),
    feedbackSummary(branchId),
  ]);

  const tab = (value: FeedbackKind | null, label: string) => (
    <Link
      key={label}
      href={value ? `/app/feedback?kind=${value}` : "/app/feedback"}
      aria-current={kind === value ? "page" : undefined}
      className={cn(
        "-mb-px border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
        kind === value ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </Link>
  );
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (kind) q.set("kind", kind);
    if (p > 1) q.set("page", String(p));
    const s = q.toString();
    return s ? `/app/feedback?${s}` : "/app/feedback";
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader
        title="Complaints & Reviews"
        description="A permanent record: entries cannot be edited or deleted. Reviews are shown to the doctor by default, complaints are not."
        actions={
          can(user, "feedback.create") ? (
            <Button asChild>
              <Link href="/app/feedback/new">
                <Plus />
                Record feedback
              </Link>
            </Button>
          ) : null
        }
      />
      <Notice text={params.notice} />

      {summary.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {summary.slice(0, 8).map((s) => (
            <div key={s.doctorId} className="rounded-lg border bg-card p-4 text-sm">
              <div className="truncate font-semibold">{s.doctorName}</div>
              <div className="mt-2 flex items-center gap-3 text-muted-foreground">
                <span className={cn(s.complaints && "font-medium text-destructive")}>
                  {s.complaints} complaint{s.complaints === 1 ? "" : "s"}
                </span>
                <span className="flex items-center gap-1">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {s.reviews ? (s.stars / s.reviews).toFixed(1) : "—"} ({s.reviews})
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <nav aria-label="Kind" className="flex gap-6 border-b">
        {tab(null, "All")}
        {tab("complaint", "Complaints")}
        {tab("review", "Reviews")}
      </nav>

      {rows.length === 0 ? (
        <EmptyState
          title={page > 1 ? "No more entries" : "Nothing recorded"}
          description="Complaints and reviews about doctors appear here once recorded."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Doctor</TableHead>
              <TableHead>Kind</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Rating</TableHead>
              <TableHead>Branch</TableHead>
              <TableHead>Doctor sees it</TableHead>
              <TableHead>Recorded</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/app/feedback/${r.id}`} className="font-medium underline-offset-4 hover:underline">
                    {r.doctorName}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge tone={r.kind === "complaint" ? "danger" : "positive"}>{r.kind === "complaint" ? "Complaint" : "Review"}</Badge>
                </TableCell>
                <TableCell>{r.category === "Other" && r.categoryOther ? r.categoryOther : r.category}</TableCell>
                <TableCell className="font-mono text-[13px] tabular-nums">
                  {r.kind === "review" ? `${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}` : `Severity ${r.rating}/5`}
                </TableCell>
                <TableCell>{r.branchName}</TableCell>
                <TableCell>{r.visibleToDoctor ? "Yes" : "No"}</TableCell>
                <TableCell className="text-muted-foreground">
                  {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: user.entity.timezone })}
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
