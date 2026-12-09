import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { getCurrentUser } from "@/lib/auth/session";
import { myFeedback } from "@/lib/feedback/data";

export const instant = false;

export const metadata: Metadata = { title: "My Feedback" };

export default async function MyFeedbackPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!user.doctorId) return <AccessDenied />;
  const rows = await myFeedback();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader title="My Feedback" description="Reviews and complaints about your work that have been shared with you." />
      {rows.length === 0 ? (
        <EmptyState title="Nothing shared yet" description="Feedback shared with you will appear here." />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Card>
                <CardContent className="flex flex-col gap-2 pt-6 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={r.kind === "review" ? "positive" : "warning"}>{r.kind === "review" ? "Review" : "Complaint"}</Badge>
                    <span className="font-medium">{r.category}</span>
                    <span className="text-muted-foreground">
                      {r.kind === "review" ? `${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}` : `Severity ${r.rating}/5`}
                    </span>
                  </div>
                  {r.comment ? <p>{r.comment}</p> : null}
                  <p className="text-muted-foreground">
                    {r.branchName} · {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: user.entity.timezone })}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
