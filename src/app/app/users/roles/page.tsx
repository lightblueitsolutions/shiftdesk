import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Copy, Plus } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { RowActions } from "@/components/masters/row-actions";
import { SettingsShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Badge, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { deleteRoleAction } from "@/lib/masters/delete-actions";
import { listRoles } from "@/lib/users/data";

import { UsersTabs } from "../tabs";

export const instant = false;

export const metadata: Metadata = { title: "Roles" };

export default async function RolesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "roles.manage") && !can(user, "roles.view")) return <AccessDenied />;
  const canManage = can(user, "roles.manage");

  const roles = await listRoles();

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="Users & Roles"
        description="A role is a named set of permissions. Give one to each user."
        actions={
          canManage ? (
            <Button asChild>
              <Link href="/app/users/roles/new"><Plus />Add role</Link>
            </Button>
          ) : undefined
        }
      />
      <SettingsShell user={user} activeHref="/app/users/roles">
        <UsersTabs current="roles" showRoles />
        <p className="text-sm text-muted-foreground">Template roles are built in and can&apos;t be changed. Use one as it is, or copy it and adjust the copy.</p>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Role</TableHead>
              <TableHead>Permissions</TableHead>
              <TableHead>Active users</TableHead>
              <TableHead className="w-24 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {roles.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <Link href={`/app/users/roles/${r.id}`} className="font-medium underline-offset-4 hover:underline">{r.name}</Link>
                    {r.isSystem ? <Badge tone="positive">Template</Badge> : null}
                  </div>
                  {r.description ? <div className="text-xs text-muted-foreground">{r.description}</div> : null}
                </TableCell>
                <TableCell>{r.permissionCount}</TableCell>
                <TableCell>{r.userCount}</TableCell>
                <TableCell>
                  <div className="flex items-center justify-end gap-1">
                    {canManage ? (
                      <Button asChild variant="ghost" size="icon" aria-label={`Copy ${r.name}`} title="Copy">
                        <Link href={`/app/users/roles/new?from=${r.id}`}>
                          <Copy className="size-4" />
                        </Link>
                      </Button>
                    ) : null}
                    <RowActions editHref={`/app/users/roles/${r.id}`} name={r.name} onDelete={r.isSystem || !can(user, "roles.delete") ? undefined : deleteRoleAction.bind(null, r.id)} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </SettingsShell>
    </div>
  );
}
