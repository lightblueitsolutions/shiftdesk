import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { getDoctor, listBranchChoices, listManagers } from "@/lib/doctors/data";

import { DoctorForm } from "../doctor-form";

export const instant = false;

export const metadata: Metadata = { title: "Doctor" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DoctorPage({ params }: PageProps<"/app/doctors/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "doctors.view")) notFound();

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // RLS returns nothing for a doctor in another tenant or outside the
  // caller's branches.
  const doctor = await getDoctor(id, todayIn(user.entity.timezone));
  if (!doctor) notFound();

  const canManage = can(user, "doctors.manage");
  const [branches, managers] = await Promise.all([listBranchChoices(), canManage ? listManagers() : []]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={doctor.fullName}
        description={canManage ? undefined : "You can view this doctor but not edit them."}
        backTo="/app/doctors"
        backLabel="Doctors"
      />
      <DoctorForm
        doctor={doctor}
        initialCategory={doctor.category}
        branches={branches}
        managers={managers}
        canEditRates={can(user, "settings.wage.manage")}
        readOnly={!canManage}
      />
    </div>
  );
}
