import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getRole, listPermissionGroups } from "@/lib/users/data";

import { RoleAiAssistant } from "../role-ai-assistant";
import { RoleForm } from "../role-form";

export const instant = false;

export const metadata: Metadata = { title: "Add role" };

export default async function NewRolePage({ searchParams }: PageProps<"/app/users/roles/new">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "roles.manage")) return <AccessDenied />;

  const { from } = await searchParams;
  const [groups, source] = await Promise.all([
    listPermissionGroups(),
    typeof from === "string" && /^[0-9a-f-]{36}$/i.test(from) ? getRole(from) : Promise.resolve(null),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader title={source ? `Copy of ${source.name}` : "Add role"} backTo="/app/users/roles" backLabel="Roles" />
      <RoleForm key={crypto.randomUUID()} role={null} copyFrom={source} groups={groups} grantable={user.isEntityAdmin ? "all" : [...user.permissions]}
        aiCard={<RoleAiAssistant roleId={null} on={false} canEdit={false} tenantOn isSystem={false} canOpenSettings={false} />}
      />
    </div>
  );
}
