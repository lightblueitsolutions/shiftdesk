import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, formatTime, wallTime } from "@/lib/dates";
import { getTimesheetShift } from "@/lib/timesheets/data";

import { CorrectionForm } from "./correction-form";

export const instant = false;

export const metadata: Metadata = { title: "Correct attendance" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CorrectionPage({ params, searchParams }: PageProps<"/app/timesheets/[shiftId]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "timesheets.manage")) return <AccessDenied />;

  const { shiftId } = await params;
  if (!UUID.test(shiftId)) notFound();
  const row = await getTimesheetShift(shiftId);
  if (!row) notFound();

  const { returnTo } = await searchParams;
  const back = typeof returnTo === "string" && returnTo.startsWith("/app/timesheets") ? returnTo : `/app/timesheets?date=${row.date}`;
  const tz = user.entity.timezone;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageHeader
        title={`${row.doctorName}, ${formatDay(row.date)}`}
        description={`${row.branchName}, scheduled ${formatTime(row.start)} – ${formatTime(row.end)}. Enter the actual times; effective times and pay follow from the round-off rules.`}
        backTo={back}
        backLabel="Timesheets"
      />
      <CorrectionForm
        key={JSON.stringify(row.record)}
        shiftId={row.shiftId}
        date={row.date}
        actualIn={wallTime(row.record?.actualIn ?? null, tz)}
        actualOut={wallTime(row.record?.actualOut ?? null, tz)}
        returnTo={back}
      />
    </div>
  );
}
