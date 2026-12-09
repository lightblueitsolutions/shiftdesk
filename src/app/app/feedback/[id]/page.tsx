import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, Eye, EyeOff } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Notice } from "@/components/requests/labels";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { setVisibilityAction } from "@/lib/feedback/actions";
import { getFeedback } from "@/lib/feedback/data";

export const instant = false;

export const metadata: Metadata = { title: "Feedback" };

export default async function FeedbackDetailPage({ params, searchParams }: PageProps<"/app/feedback/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "feedback.view")) return <AccessDenied />;
  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  const f = await getFeedback(id);
  if (!f) notFound();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link href="/app/feedback" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        Complaints & Reviews
      </Link>
      <PageHeader title={f.doctorName} description={`${f.kind === "complaint" ? "Complaint" : "Review"} · ${f.branchName}`} />
      <Notice text={notice} />
      <Card>
        <CardContent className="grid gap-4 pt-6 text-sm sm:grid-cols-2">
          <div>
            <div className="text-muted-foreground">{f.kind === "review" ? "Stars" : "Severity"}</div>
            <div className="mt-1 font-medium">{f.kind === "review" ? `${"★".repeat(f.rating)}${"☆".repeat(5 - f.rating)}` : `${f.rating} of 5`}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Category</div>
            <div className="mt-1 font-medium">{f.category === "Other" && f.categoryOther ? `Other: ${f.categoryOther}` : f.category}</div>
          </div>
          <div className="sm:col-span-2">
            <div className="text-muted-foreground">Details</div>
            <div className="mt-1 whitespace-pre-wrap">{f.comment ?? "—"}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Recorded</div>
            <div className="mt-1">
              {new Date(f.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: user.entity.timezone })}{" "}
              by {f.submittedBy}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">Doctor sees it</div>
            <div className="mt-1">
              <Badge tone={f.visibleToDoctor ? "positive" : "neutral"}>{f.visibleToDoctor ? "Visible" : "Hidden"}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>
      <form action={setVisibilityAction.bind(null, f.id, !f.visibleToDoctor)} className="flex justify-end">
        <Button type="submit" variant="outline">
          {f.visibleToDoctor ? <EyeOff /> : <Eye />}
          {f.visibleToDoctor ? "Hide from doctor" : "Show to doctor"}
        </Button>
      </form>
    </div>
  );
}
