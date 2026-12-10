import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { Notice } from "@/components/requests/labels";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { getDoctor, listBranchChoices, listManagers } from "@/lib/doctors/data";

import { getApplyTdsToOncall, getAttendanceDefaults } from "@/lib/settings/data";
import { DoctorForm } from "../doctor-form";
import { DoctorLoginCard } from "./login-card";

export const instant = false;

export const metadata: Metadata = { title: "Doctor" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DoctorPage({ params, searchParams }: PageProps<"/app/doctors/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "doctors.view")) return <AccessDenied />;

  const [{ id }, { notice }] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();

  // RLS returns nothing for a doctor in another tenant or outside the
  // caller's branches.
  const doctor = await getDoctor(id, todayIn(user.entity.timezone));
  if (!doctor) notFound();

  const canManageAll = can(user, "doctors.manage");
  const canManage = canManageAll || (can(user, "doctors.manage_oncall") && doctor.category === "on_call");
  const [branches, managers, orgDefaults, applyTdsToOncall] = await Promise.all([
    listBranchChoices(),
    canManage ? listManagers() : [],
    getAttendanceDefaults(user.entity.id),
    getApplyTdsToOncall(user.entity.id),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={doctor.fullName}
        description={canManage ? undefined : "You can view this doctor but not edit them."}
        backTo="/app/users"
        backLabel="Doctors"
      />
      <Notice text={typeof notice === "string" ? notice : undefined} />
      {/*
        Next keeps recently visited pages alive in the background, form state
        and all. Keying on the data remounts the form when it changes, or a
        reopened doctor would still show the values from before the last save.
        The other edit pages do the same; the add pages key on each visit.
      */}
      <DoctorForm
        key={JSON.stringify(doctor)}
        doctor={doctor}
        initialCategory={doctor.category}
        branches={branches}
        managers={managers}
        canEditRates={can(user, "settings.wage.manage")}
        defaultRounding={orgDefaults.rounding}
        applyTdsToOncall={applyTdsToOncall}
        readOnly={!canManage}
        lockCategory={!canManageAll}
      />
      {doctor.category === "permanent" ? (
        <DoctorLoginCard
          doctorId={doctor.id}
          login={doctor.login}
          canCreate={canManage && can(user, "users.manage")}
          canManageUsers={can(user, "users.manage")}
        />
      ) : null}
    </div>
  );
}
