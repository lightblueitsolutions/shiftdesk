import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listPermissionGroups } from "@/lib/users/data";

import { RoleForm } from "../role-form";

export const instant = false;

export const metadata: Metadata = { title: "Add role" };

export default async function NewRolePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "roles.manage")) notFound();

  const groups = await listPermissionGroups();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Add role" backTo="/app/users/roles" backLabel="Roles" />
      <RoleForm key={crypto.randomUUID()} role={null} groups={groups} grantable={user.isEntityAdmin ? "all" : [...user.permissions]} />
    </div>
  );
}
