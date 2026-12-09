import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { RowActions } from "@/components/masters/row-actions";
import { SettingsShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listBranches } from "@/lib/branches/data";
import { deleteBranchAction } from "@/lib/masters/delete-actions";

export const instant = false;

export const metadata: Metadata = { title: "Branches" };

export default async function BranchesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "branches.view")) return <AccessDenied />;

  const branches = await listBranches();
  const canManage = can(user, "branches.manage");

  const addButton = canManage ? (
    <Button asChild>
      <Link href="/app/branches/new">
        <Plus />
        Add branch
      </Link>
    </Button>
  ) : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="Branches"
        description="Every location where shifts are rostered and attendance is marked."
        actions={addButton}
      />

      <SettingsShell user={user} activeHref="/app/branches">
        {branches.length === 0 ? (
          <EmptyState
            title="No branches yet"
            description="Add your first branch to start rostering doctors."
            action={addButton}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Branch</TableHead>
                <TableHead>Branch ID</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((b) => (
                <TableRow key={b.id} data-inactive={!b.isActive}>
                  <TableCell>
                    <Link
                      href={`/app/branches/${b.id}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {b.fullName}
                    </Link>
                    <div className="text-xs text-muted-foreground">{b.shortName}</div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{b.branchCode ?? "—"}</TableCell>
                  <TableCell>{b.managerName ?? "—"}</TableCell>
                  <TableCell className="text-xs">
                    <div>{b.phone ?? "—"}</div>
                    {b.email ? <div className="text-muted-foreground">{b.email}</div> : null}
                  </TableCell>
                  <TableCell>
                    {b.isActive ? <Badge tone="positive">Active</Badge> : <Badge>Inactive</Badge>}
                  </TableCell>
                  <TableCell>
                    {/* No pencil without the right to edit: it only opened a read-only page (Demo audit B-09). */}
                    {canManage ? (
                      <RowActions editHref={`/app/branches/${b.id}`} name={b.fullName} onDelete={can(user, "branches.delete") ? deleteBranchAction.bind(null, b.id) : undefined} />
                    ) : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SettingsShell>
    </div>
  );
}
