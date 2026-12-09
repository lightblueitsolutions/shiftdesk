import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, canSelf, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { listLeaveDoctors, listLeaveTypes } from "@/lib/leave/data";

import { LeaveForm } from "./leave-form";

export const instant = false;

export const metadata: Metadata = { title: "Apply for Leave" };

export default async function NewLeavePage({ searchParams }: PageProps<"/app/leave/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!canSelf(user, "self.leave.apply")) return <AccessDenied />;
  // A doctor's own login files only for themself; RLS shows them no one else.
  const self = user.doctorId !== null && !can(user, "leave.approve");

  const [{ doctor }, doctors, types] = await Promise.all([searchParams, listLeaveDoctors(), listLeaveTypes()]);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader
        title="Apply for Leave"
        description={
          self
            ? "A single day, or a continuous run of up to 31 days. Your approver is notified in their queue."
            : "File leave on a doctor's behalf. A single day, or a continuous run of up to 31 days."
        }
      />
      <LeaveForm
        key={crypto.randomUUID()}
        doctors={doctors}
        types={types}
        today={todayIn(user.entity.timezone)}
        doctorId={typeof doctor === "string" ? doctor : (user.doctorId ?? "")}
      />
    </div>
  );
}
