import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listBranchOptions, listRoleOptions } from "@/lib/users/data";

import { UserForm } from "../user-form";

export const instant = false;

export const metadata: Metadata = { title: "Add user" };

export default async function NewUserPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "users.manage")) notFound();

  const [roles, branches] = await Promise.all([listRoleOptions(), listBranchOptions()]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Add user" backTo="/app/users" backLabel="Users" />
      <UserForm key={crypto.randomUUID()} user={null} roles={roles} branches={branches} actorIsEntityAdmin={user.isEntityAdmin} isSelf={false} />
    </div>
  );
}
