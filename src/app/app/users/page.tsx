import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { RowActions } from "@/components/masters/row-actions";
import { SettingsShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Pager, pageParam } from "@/components/ui/pager";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { deleteUserAction } from "@/lib/masters/delete-actions";
import { listUsers } from "@/lib/users/data";

import { UsersTabs } from "./tabs";

export const instant = false;

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: PageProps<"/app/users">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "users.view")) notFound();

  const { created, page: pageRaw } = await searchParams;
  const page = pageParam(pageRaw);
  const branchId = await getActiveSelectedBranchId();
  const { rows: users, more } = await listUsers(page, branchId);
  const canManage = can(user, "users.manage");

  const addButton = canManage ? (
    <Button asChild>
      <Link href="/app/users/new">
        <Plus />
        Add user
      </Link>
    </Button>
  ) : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="Users & Roles"
        description="Everyone who signs in to ShiftDesk for your organisation."
        actions={addButton}
      />
      <SettingsShell user={user} activeHref="/app/users">
        <UsersTabs current="users" showRoles={can(user, "roles.manage")} />

        {typeof created === "string" ? (
          <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
            Created <strong>{created}</strong>. Give them their username and temporary password; they will choose their own password the first time they sign in.
          </p>
        ) : null}

        {users.length === 0 ? (
          <EmptyState
            title={page > 1 ? "No more users" : "No users yet"}
            description="Add the people who will manage rosters and approvals."
            action={page > 1 ? undefined : addButton}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Branches</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id} data-inactive={!u.isActive}>
                  <TableCell>
                    <Link href={`/app/users/${u.id}`} className="font-medium text-foreground underline-offset-4 hover:underline">
                      {u.fullName}
                    </Link>
                    <div className="font-mono text-xs text-muted-foreground">@{u.username}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {u.isEntityAdmin ? <Badge tone="positive">Entity admin</Badge> : null}
                      <span>{u.roleName ?? (u.isEntityAdmin ? "" : "No role")}</span>
                      {u.isApprover ? <Badge>Approver</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">{u.branchNames.length ? u.branchNames.join(", ") : "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {u.isActive ? <Badge tone="positive">Active</Badge> : <Badge>Inactive</Badge>}
                      {u.isActive && u.mustChangePassword ? <Badge tone="warning">Awaiting first sign-in</Badge> : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <RowActions editHref={`/app/users/${u.id}`} name={u.fullName} onDelete={canManage && u.id !== user.userId ? deleteUserAction.bind(null, u.id) : undefined} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <Pager page={page} more={more} href={(p) => (p > 1 ? `/app/users?page=${p}` : "/app/users")} />
      </SettingsShell>
    </div>
  );
}
