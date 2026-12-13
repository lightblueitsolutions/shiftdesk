import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import Link from "next/link";
import { Copy } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getRole, listPermissionGroups } from "@/lib/users/data";
import { createClient } from "@/lib/supabase/server";

import { RoleAiAssistant } from "../role-ai-assistant";
import { RoleForm } from "../role-form";

export const instant = false;

export const metadata: Metadata = { title: "Edit role" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditRolePage({ params }: PageProps<"/app/users/roles/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "roles.manage") && !can(user, "roles.view")) return <AccessDenied />;

  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const [role, groups] = await Promise.all([getRole(id), listPermissionGroups()]);
  if (!role) notFound();

  const supabase = await createClient();
  // Mirrors the database guard: you cannot edit the role you hold yourself.
  let ownRole = false;
  if (!user.isEntityAdmin) {
    const { data } = await supabase.from("users").select("role_id").eq("id", user.userId).maybeSingle();
    ownRole = data?.role_id === role.id;
  }
  const { data: entity } = await supabase.from("entities").select("ai_assistant_on").eq("id", user.entity.id).maybeSingle();
  const grantable = !can(user, "roles.manage") ? [] : user.isEntityAdmin ? "all" : ownRole ? [] : [...user.permissions];
  // A role holding a permission you lack is above you (BUG-04): the database refuses it too.
  const withinYou = grantable === "all" || role.permissionCodes.every((c) => grantable.includes(c));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title={role.name}
        description={
          role.isSystem
            ? "Built-in template role. Use it as it is, or copy it and adjust."
            : ownRole
              ? "This is your own role, so you cannot change its permissions."
              : undefined
        }
        actions={
          can(user, "roles.manage") ? (
            <Button asChild variant="outline">
              <Link href={`/app/users/roles/new?from=${role.id}`}>
                <Copy />
                Copy this role
              </Link>
            </Button>
          ) : undefined
        }
        backTo="/app/users/roles"
        backLabel="Roles"
      />
      <RoleForm
        key={JSON.stringify(role)}
        role={role}
        groups={groups}
        grantable={grantable}
        aiCard={
          <RoleAiAssistant
            roleId={role.id}
            on={role.aiAssistant}
            canEdit={can(user, "roles.manage") && !ownRole && withinYou}
            tenantOn={entity?.ai_assistant_on === true}
            isSystem={role.isSystem}
            canOpenSettings={can(user, "ai_assistant.view")}
          />
        }
      />
    </div>
  );
}
