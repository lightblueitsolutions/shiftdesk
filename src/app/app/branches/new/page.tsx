import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listManagerCandidates } from "@/lib/branches/data";
import { getAttendanceDefaults } from "@/lib/settings/data";

import { BranchForm } from "../branch-form";

export const instant = false;

export const metadata: Metadata = { title: "Add branch" };

export default async function NewBranchPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "branches.manage")) return <AccessDenied />;

  const [managers, orgDefaults] = await Promise.all([listManagerCandidates(), getAttendanceDefaults(user.entity.id)]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Add branch" backTo="/app/branches" backLabel="Branches" />
      <BranchForm key={crypto.randomUUID()} branch={null} managers={managers} orgDefaults={orgDefaults} />
    </div>
  );
}
