import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listBranchOptions, listRoleOptions } from "@/lib/users/data";

import { UserForm } from "../user-form";

export const instant = false;

export const metadata: Metadata = { title: "Add user" };

export default async function NewUserPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const canDoctor = can(user, "doctors.manage");
  if (!can(user, "users.manage")) {
    if (canDoctor) redirect("/app/doctors/new");
    notFound();
  }

  const [roles, branches] = await Promise.all([listRoleOptions(), listBranchOptions()]);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader title="Add person" backTo="/app/users" backLabel="People" />
      {canDoctor ? (
        <div className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          <p className="text-sm font-medium">Is this person a doctor?</p>
          <p className="text-sm text-muted-foreground">
            Doctors are added with their category; the matching doctor role is given automatically if they get a login.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/app/doctors/new?category=permanent">Yes, a permanent doctor</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/doctors/new?category=on_call">Yes, an on-call doctor</Link>
            </Button>
          </div>
          <p className="pt-2 text-sm text-muted-foreground">Otherwise, fill in the staff details below.</p>
        </div>
      ) : null}
      <UserForm key={crypto.randomUUID()} user={null} roles={roles} branches={branches} actorIsEntityAdmin={user.isEntityAdmin} isSelf={false} />
    </div>
  );
}
