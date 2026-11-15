import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, isIsoDate } from "@/lib/dates";
import { getShiftDetail, listActiveBranches } from "@/lib/schedule/data";

import { ShiftForm } from "./shift-form";

export const instant = false;

export const metadata: Metadata = { title: "Shift" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ShiftPage({ searchParams }: PageProps<"/app/schedule/shift">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.manage")) notFound();

  const { doctor, date, id, returnTo } = await searchParams;
  if (typeof doctor !== "string" || !UUID.test(doctor) || !isIsoDate(date)) notFound();
  const shiftId = typeof id === "string" && UUID.test(id) ? id : null;

  const [shift, branches] = await Promise.all([getShiftDetail(doctor, date, shiftId), listActiveBranches()]);
  if (!shift) notFound();

  const back = typeof returnTo === "string" && returnTo.startsWith("/app/schedule") ? returnTo : "/app/schedule";

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageHeader
        title={`${shift.doctorName}, ${formatDay(shift.date)}`}
        description={
          shift.id
            ? `${shift.published ? "Published" : "Draft"} · ${SOURCE[shift.source ?? ""] ?? "Shift"}. Saving puts it back to draft until the week is published.`
            : "A one-off shift, added to the roster as a draft."
        }
        backTo={back}
        backLabel="Schedule"
      />
      <ShiftForm
        key={JSON.stringify(shift)}
        shift={shift}
        branches={branches.filter((b) => shift.doctorBranchIds.includes(b.id))}
        returnTo={back}
      />
    </div>
  );
}

const SOURCE: Record<string, string> = {
  template: "From the weekly template",
  override: "Changed from the template",
  one_off: "One-off",
  swap: "From a swap",
  offer: "From an offer",
  backfill: "Backfilled",
};
