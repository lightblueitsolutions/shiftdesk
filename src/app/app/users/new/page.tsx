import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listBranchOptions, listRoleOptions } from "@/lib/users/data";

import { DoctorIntakeChoice } from "../doctor-intake-choice";
import { UserForm } from "../user-form";

export const instant = false;

export const metadata: Metadata = { title: "Add user" };

export default async function NewUserPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const canManageAll = can(user, "doctors.manage");
  const canDoctor = canManageAll || can(user, "doctors.manage_oncall");
  if (!can(user, "users.manage")) {
    if (canDoctor) redirect("/app/doctors/new");
    return <AccessDenied />;
  }

  const [roles, branches] = await Promise.all([listRoleOptions(user), listBranchOptions()]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Add person" backTo="/app/users" backLabel="People" />
      {canDoctor ? <DoctorIntakeChoice onCallOnly={!canManageAll} /> : null}
      <UserForm key={crypto.randomUUID()} user={null} roles={roles} branches={branches} actorIsEntityAdmin={user.isEntityAdmin} actorIsApprover={user.isApprover} isSelf={false} />
    </div>
  );
}
