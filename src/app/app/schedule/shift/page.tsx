import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MessageCircle, Send } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { CountdownConfirm } from "@/components/ui/countdown-confirm";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { formatDay, formatTime, isIsoDate } from "@/lib/dates";
import { whatsAppHref } from "@/lib/phone";
import { publishShiftAction } from "@/lib/schedule/actions";
import { getShiftDetail, listActiveBranches, listRosterDoctors, listTimings } from "@/lib/schedule/data";
import { getWhatsappLinkRequiresPublished } from "@/lib/settings/data";

import { ShiftForm } from "./shift-form";

export const instant = false;

export const metadata: Metadata = { title: "Shift" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ShiftPage({ searchParams }: PageProps<"/app/schedule/shift">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "schedule.manage")) return <AccessDenied />;

  const { doctor, date, id, returnTo } = await searchParams;
  const back = typeof returnTo === "string" && returnTo.startsWith("/app/schedule") ? returnTo : "/app/schedule";

  // No doctor in the URL: the "Add shift" screen, which picks date, timing and doctor itself.
  if (typeof doctor !== "string") {
    const day = isIsoDate(date) ? date : null;
    const [branches, doctors, timings] = await Promise.all([listActiveBranches(), listRosterDoctors(), listTimings(day)]);
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <PageHeader
          title="Add a shift"
          description="Pick the date, the shift timing and the doctor. It is added as a draft."
          backTo={back}
          backLabel="Schedule"
        />
        <ShiftForm shift={null} branches={branches} doctors={doctors} timings={timings} defaultDate={day ?? ""} returnTo={back} />
      </div>
    );
  }

  if (!UUID.test(doctor) || !isIsoDate(date)) notFound();
  const shiftId = typeof id === "string" && UUID.test(id) ? id : null;

  const [shift, branches, timings, whatsappRequiresPublished] = await Promise.all([
    getShiftDetail(doctor, date, shiftId),
    listActiveBranches(),
    listTimings(date),
    getWhatsappLinkRequiresPublished(user.entity.id),
  ]);
  if (!shift) notFound();

  const branchName = branches.find((b) => b.id === shift.branchId)?.name ?? "";
  const isWorking = shift.id && shift.dayType === "working" && shift.start && shift.end;
  const message = isWorking
    ? [
        `Dear ${shift.doctorName.replace(/^Dr\.?\s+/i, "").split(" ")[0]},`,
        "",
        `You have been assigned a shift on ${formatDay(shift.date)} at ${branchName}, from ${formatTime(shift.start)} to ${formatTime(shift.end)}.`,
        "Kindly avoid any leave on this day. If anything is urgent, please apply for unpaid leave.",
        "",
        `Scheduled by ${user.fullName} (${user.username}).`,
      ].join("\n")
    : null;
  const canContact = message !== null && (!whatsappRequiresPublished || shift.published);

  // Mirrors the server-side gate in assignWorkingShift/removeShift: a holder
  // of only schedule.manage can still see this screen, but not change or
  // remove a shift that's already published, unless they also hold the
  // full or on-call-scoped "edit a published shift" right.
  const canEditPublished =
    !shift.published ||
    can(user, "schedule.edit_published") ||
    (shift.doctorCategory === "on_call" && can(user, "schedule.edit_published_oncall"));

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageHeader
        title={`${shift.doctorName}, ${formatDay(shift.date)}`}
        description={
          shift.id
            ? `${shift.published ? "Published" : "Draft"} · ${SOURCE[shift.source ?? ""] ?? "Shift"}. Saving puts it back to draft until it is published.`
            : "A one-off shift, added to the roster as a draft."
        }
        backTo={back}
        backLabel="Schedule"
      />

      {shift.id ? (
        <div className="flex flex-wrap gap-2">
          {!shift.published && can(user, "schedule.publish") ? (
            <CountdownConfirm
              label={
                <>
                  <Send />
                  Publish this shift
                </>
              }
              title="Publish this shift only?"
              body={`Are you sure you want to publish ${shift.doctorName}'s shift on ${formatDay(shift.date)} without the full week? They will be notified now. You can still change it later.`}
              confirmLabel="Confirm"
              action={publishShiftAction.bind(null, shift.id)}
            />
          ) : null}
          {canContact ? (
            <>
              <Button asChild variant="outline">
                <a href={whatsAppHref(shift.doctorMobile, message!)} target="_blank" rel="noreferrer">
                  <MessageCircle />
                  WhatsApp {shift.doctorName.split(" ").slice(0, 2).join(" ")}
                </a>
              </Button>
              <CopyButton text={message!} />
            </>
          ) : null}
        </div>
      ) : null}

      <ShiftForm
        key={JSON.stringify(shift)}
        shift={shift}
        branches={branches.filter((b) => shift.doctorBranchIds.includes(b.id))}
        timings={timings}
        returnTo={back}
        canEdit={canEditPublished}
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
