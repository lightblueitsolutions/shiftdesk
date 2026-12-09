import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { shiftLabel } from "@/components/requests/labels";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { getShiftRef, listUpcomingShifts, permanentDoctorsAt, requestSettings } from "@/lib/requests/data";

import { SwapForm } from "../../request-forms";
import { ShiftPicker } from "../../shift-picker";

export const instant = false;

export const metadata: Metadata = { title: "Raise a swap" };

export default async function NewSwapPage({ searchParams }: PageProps<"/app/requests/swap/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "requests.manage")) return <AccessDenied />;

  const { shift: shiftParam } = await searchParams;
  const today = todayIn(user.entity.timezone);
  const shift = typeof shiftParam === "string" && /^[0-9a-f-]{36}$/i.test(shiftParam) ? await getShiftRef(shiftParam) : null;
  const settings = await requestSettings(user.entity.id);

  if (!shift) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <PageHeader title="Raise a swap" description="Step 1 of 2: the shift a doctor wants to give up." />
        <ShiftPicker action="/app/requests/swap/new" shifts={await listUpcomingShifts(today)} label="Shift to swap" />
      </div>
    );
  }

  const [doctors, upcoming] = await Promise.all([permanentDoctorsAt(shift.branchId), listUpcomingShifts(today)]);
  const others = doctors.filter((d) => d.id !== shift.doctorId);
  const options = others.map((d) => ({
    group: d.name,
    items: [
      { value: `${d.id}|`, label: `${d.name}: covers it, nothing in return` },
      ...upcoming
        .filter((s) => s.doctorId === d.id)
        .map((s) => ({ value: `${d.id}|${s.id}`, label: `${d.name}: swaps for ${shiftLabel(s, false)}` })),
    ],
  }));
  const approvals = [
    settings.needsCounterparty ? "the other doctor accepts" : null,
    settings.needsApprover ? "an approver approves" : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader title="Raise a swap" description="Step 2 of 2: who takes it, and what they give back." />
      <Card>
        <CardContent className="flex items-center justify-between gap-3 pt-6 text-sm">
          <span className="font-medium">{shiftLabel(shift)}</span>
          <Link href="/app/requests/swap/new" className="text-primary underline-offset-4 hover:underline">
            Change
          </Link>
        </CardContent>
      </Card>
      <SwapForm
        shiftId={shift.id}
        options={options}
        approvals={
          approvals.length
            ? `The roster changes once ${approvals.join(" and ")}. The swap expires 48 hours after it is raised, or an hour before the shift, whichever is sooner.`
            : "No approvals are switched on, so the roster changes as soon as the swap is raised."
        }
      />
    </div>
  );
}
