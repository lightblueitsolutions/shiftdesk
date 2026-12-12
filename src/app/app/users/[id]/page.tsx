import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getUser, listBranchOptions, listRoleOptions } from "@/lib/users/data";

import { UserForm } from "../user-form";
import { ChangeUsername } from "./change-username";
import { ResetPassword } from "./reset-password";
import { ResetTwoFactor } from "./reset-two-factor";

export const instant = false;

export const metadata: Metadata = { title: "Edit user" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditUserPage({ params }: PageProps<"/app/users/[id]">) {
  const actor = await getCurrentUser();
  if (!actor) redirect("/sign-in");
  if (!can(actor, "users.view")) return <AccessDenied />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const user = await getUser(id);
  if (!user) notFound();

  const isSelf = user.id === actor.userId;
  const manager = can(actor, "users.manage");
  const [roles, branches] = manager
    ? await Promise.all([listRoleOptions(actor), listBranchOptions()])
    : [[], []];
  // Mirrors the database guards: only an entity admin may edit an entity
  // admin, and nobody may edit a user whose role has permissions they lack
  // (BUG-04) — apart from their own profile.
  const outranked = !isSelf && user.roleId !== null && roles.find((r) => r.id === user.roleId)?.grantable === false;
  const canEdit = manager && (!user.isEntityAdmin || actor.isEntityAdmin) && !outranked;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={user.fullName}
        description={
          canEdit
            ? undefined
            : outranked
              ? "This person's role has permissions you don't hold, so only an entity admin or someone with at least the same permissions can edit them."
              : "You can view this user but not edit them."
        }
        backTo="/app/users"
        backLabel="Users"
      />
      {canEdit ? (
        <>
          <UserForm key={JSON.stringify(user)} user={user} roles={roles} branches={branches} actorIsEntityAdmin={actor.isEntityAdmin} actorIsApprover={actor.isApprover} isSelf={isSelf} />
          {isSelf ? null : (
            <>
              <ChangeUsername userId={user.id} username={user.username} />
              <ResetPassword userId={user.id} />
              <ResetTwoFactor userId={user.id} />
            </>
          )}
        </>
      ) : (
        <dl className="grid gap-4 rounded-lg border p-6 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Username</dt><dd className="font-mono">@{user.username}</dd></div>
          <div><dt className="text-muted-foreground">Phone</dt><dd>{user.phone ?? "—"}</dd></div>
          <div className="flex gap-1.5 sm:col-span-2">
            {user.isEntityAdmin ? <Badge tone="positive">Entity admin</Badge> : null}
            {user.isApprover ? <Badge>Approver</Badge> : null}
            {user.isActive ? <Badge tone="positive">Active</Badge> : <Badge>Inactive</Badge>}
          </div>
        </dl>
      )}
    </div>
  );
}
