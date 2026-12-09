import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getTemplate, listActiveBranches } from "@/lib/schedule/data";

import { TemplateForm } from "./template-form";

export const instant = false;

export const metadata: Metadata = { title: "Weekly template" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TemplatePage({ params, searchParams }: PageProps<"/app/schedule/templates/[doctorId]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.manage")) return <AccessDenied />;

  const { doctorId } = await params;
  if (!UUID.test(doctorId)) notFound();
  const { returnTo } = await searchParams;

  const [doctor, branches] = await Promise.all([getTemplate(doctorId), listActiveBranches()]);
  if (!doctor) notFound();

  const back = typeof returnTo === "string" && returnTo.startsWith("/app/schedule") ? returnTo : "/app/schedule";

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={`Weekly template: ${doctor.fullName}`}
        description="The pattern this doctor works every week. Filling the roster turns it into draft shifts; days that already have a shift are left alone."
        backTo={back}
        backLabel="Schedule"
      />
      <TemplateForm
        key={JSON.stringify(doctor)}
        doctor={doctor}
        branches={branches.filter((b) => doctor.branchIds.includes(b.id))}
        returnTo={back}
      />
    </div>
  );
}
