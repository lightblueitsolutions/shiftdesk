import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { listRecordHistory } from "@/lib/activity/data";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, formatTime, wallTime } from "@/lib/dates";
import { getTimesheetShift } from "@/lib/timesheets/data";

import { CorrectionForm } from "./correction-form";
import { HistoryList } from "./history-list";

export const instant = false;

export const metadata: Metadata = { title: "Correct attendance" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CorrectionPage({ params, searchParams }: PageProps<"/app/timesheets/[shiftId]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const canView = can(user, "timesheets.manage") || can(user, "timesheets.backdate") || can(user, "timesheets.edit");
  if (!canView) return <AccessDenied />;

  const { shiftId } = await params;
  if (!UUID.test(shiftId)) notFound();
  const row = await getTimesheetShift(shiftId);
  if (!row) notFound();

  const { returnTo } = await searchParams;
  const back = typeof returnTo === "string" && returnTo.startsWith("/app/timesheets") ? returnTo : `/app/timesheets?date=${row.date}`;
  const tz = user.entity.timezone;
  const hadEntry = Boolean(row.record?.actualIn || row.record?.actualOut);
  // Only the fields someone reviewing a correction cares about — the engine
  // recomputes effective times, late/OT minutes and status on every save,
  // and logging those too would bury the actual change.
  const RELEVANT = new Set(["actual_in_at", "actual_out_at", "status", "backdated", "change_reason"]);
  const history = row.record
    ? (await listRecordHistory("attendance_records", row.record.id)).filter((h) => h.action === "insert" || (h.field && RELEVANT.has(h.field)))
    : [];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageHeader
        title={`${row.doctorName}, ${formatDay(row.date)}`}
        description={`${row.branchName}, scheduled ${formatTime(row.start)} – ${formatTime(row.end)}. Type the actual times; effective times and pay follow from the round-off rules.`}
        backTo={back}
        backLabel="Timesheets"
      />
      <CorrectionForm
        key={JSON.stringify(row.record)}
        shiftId={row.shiftId}
        date={row.date}
        actualIn={wallTime(row.record?.actualIn ?? null, tz)}
        actualOut={wallTime(row.record?.actualOut ?? null, tz)}
        requireReason={hadEntry}
        returnTo={back}
      />
      <HistoryList history={history} timeZone={tz} showFullLogLink={can(user, "activity_log.view")} />
    </div>
  );
}
