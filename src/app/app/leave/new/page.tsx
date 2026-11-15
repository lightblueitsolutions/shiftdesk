import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { listLeaveDoctors, listLeaveTypes } from "@/lib/leave/data";

import { LeaveForm } from "./leave-form";

export const instant = false;

export const metadata: Metadata = { title: "Apply for Leave" };

export default async function NewLeavePage({ searchParams }: PageProps<"/app/leave/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "leave.approve")) notFound();

  const [{ doctor }, doctors, types] = await Promise.all([searchParams, listLeaveDoctors(), listLeaveTypes()]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader
        title="Apply for Leave"
        description="File leave on a doctor's behalf. A single day, or a continuous run of up to 31 days."
      />
      <LeaveForm
        key={crypto.randomUUID()}
        doctors={doctors}
        types={types}
        today={todayIn(user.entity.timezone)}
        doctorId={typeof doctor === "string" ? doctor : ""}
      />
    </div>
  );
}
