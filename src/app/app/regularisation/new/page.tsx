import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { regularisableShifts } from "@/lib/regularisation/data";

import { RegularisationForm } from "./regularisation-form";

export const instant = false;

export const metadata: Metadata = { title: "Regularise a shift" };

export default async function NewRegularisationPage({ searchParams }: PageProps<"/app/regularisation/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const staff = can(user, "timesheets.manage");
  if (!staff && !user.doctorId) redirect("/app/regularisation");

  const params = await searchParams;
  const shifts = await regularisableShifts(todayIn(user.entity.timezone), staff ? null : user.doctorId, user.entity.timezone);
  const preset = typeof params.shift === "string" ? params.shift : "";

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link href="/app/regularisation" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" />
        Regularisation
      </Link>
      <PageHeader
        title="Regularise a shift"
        description="For a shift in the last 30 days with a missed check-in, a missing check-out, or wrong times. Enter the times actually worked and say what happened."
      />
      {shifts.length ? (
        <RegularisationForm key={crypto.randomUUID()} shifts={shifts} preset={preset} showDoctor={staff} />
      ) : (
        <EmptyState title="Nothing to regularise" description="Every shift in the last 30 days is already regularised or has a request waiting." />
      )}
    </div>
  );
}
