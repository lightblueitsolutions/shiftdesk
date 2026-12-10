import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listBranchChoices, listManagers } from "@/lib/doctors/data";

import { getApplyTdsToOncall, getAttendanceDefaults } from "@/lib/settings/data";
import { DoctorForm } from "../doctor-form";

export const instant = false;

export const metadata: Metadata = { title: "Add doctor" };

export default async function NewDoctorPage({ searchParams }: PageProps<"/app/doctors/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const canManageAll = can(user, "doctors.manage");
  const canManageOnCall = can(user, "doctors.manage_oncall");
  if (!canManageAll && !canManageOnCall) return <AccessDenied />;

  const { category } = await searchParams;
  const [branches, managers, orgDefaults, applyTdsToOncall] = await Promise.all([
    listBranchChoices(),
    listManagers(),
    getAttendanceDefaults(user.entity.id),
    getApplyTdsToOncall(user.entity.id),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Add doctor" backTo="/app/users" backLabel="People" />
      <DoctorForm
        key={crypto.randomUUID()}
        doctor={null}
        initialCategory={canManageAll && category === "on_call" ? "on_call" : canManageAll ? "permanent" : "on_call"}
        lockCategory={!canManageAll}
        branches={branches}
        managers={managers}
        canEditRates={can(user, "settings.wage.manage")}
        defaultRounding={orgDefaults.rounding}
        applyTdsToOncall={applyTdsToOncall}
      />
    </div>
  );
}
