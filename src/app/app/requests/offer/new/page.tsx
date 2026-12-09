import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { shiftLabel } from "@/components/requests/labels";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { getShiftRef, listUpcomingShifts } from "@/lib/requests/data";

import { OfferForm } from "../../request-forms";
import { ShiftPicker } from "../../shift-picker";

export const instant = false;

export const metadata: Metadata = { title: "Offer a shift" };

export default async function NewOfferPage({ searchParams }: PageProps<"/app/requests/offer/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "requests.manage")) return <AccessDenied />;

  const { shift: shiftParam } = await searchParams;
  const shift = typeof shiftParam === "string" && /^[0-9a-f-]{36}$/i.test(shiftParam) ? await getShiftRef(shiftParam) : null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader title="Offer a shift" description="Post a shift for other Permanent doctors at its branch to claim." />
      {shift ? (
        <>
          <Card>
            <CardContent className="flex items-center justify-between gap-3 pt-6 text-sm">
              <span className="font-medium">{shiftLabel(shift)}</span>
              <Link href="/app/requests/offer/new" className="text-primary underline-offset-4 hover:underline">
                Change
              </Link>
            </CardContent>
          </Card>
          <OfferForm shiftId={shift.id} />
        </>
      ) : (
        <ShiftPicker action="/app/requests/offer/new" shifts={await listUpcomingShifts(todayIn(user.entity.timezone))} label="Shift to offer" />
      )}
    </div>
  );
}
