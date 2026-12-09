import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { CATEGORIES, doctorBranchOptions } from "@/lib/feedback/data";

import { FeedbackForm } from "./feedback-form";

export const instant = false;

export const metadata: Metadata = { title: "Record feedback" };

export default async function NewFeedbackPage({ searchParams }: PageProps<"/app/feedback/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "feedback.create")) return <AccessDenied />;
  const [{ kind }, targets] = await Promise.all([searchParams, doctorBranchOptions()]);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader title="Record feedback" description="A complaint or a review about a doctor. It cannot be edited once saved." />
      <FeedbackForm key={crypto.randomUUID()} targets={targets} categories={CATEGORIES} kind={kind === "review" ? "review" : "complaint"} />
    </div>
  );
}
