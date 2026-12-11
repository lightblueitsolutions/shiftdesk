import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { RowActions } from "@/components/masters/row-actions";
import { SettingsShell } from "@/components/settings/settings-shell";
import { Button } from "@/components/ui/button";
import { Pager, pageParam } from "@/components/ui/pager";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getActiveSelectedBranchId } from "@/lib/branches/selection";
import { deleteDoctorAction, deleteUserAction } from "@/lib/masters/delete-actions";
import { listPeople, type PeopleFilter } from "@/lib/people/data";
import { listActiveBranches } from "@/lib/schedule/data";
import { listRoleOptions } from "@/lib/users/data";

import { PeopleFilters } from "./people-filters";
import { UsersTabs } from "./tabs";

export const instant = false;

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: PageProps<"/app/users">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const seeDoctors = can(user, "doctors.view");
  const seeUsers = can(user, "users.view");
  if (!seeDoctors && !seeUsers) return <AccessDenied />;

  const params = await searchParams;
  const page = pageParam(params.page);
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const [branches, roles, globalBranch] = await Promise.all([listActiveBranches(), seeUsers ? listRoleOptions(user) : [], getActiveSelectedBranchId()]);
  const filter: PeopleFilter = {
    type: params.type === "doctor" || params.type === "staff" ? params.type : null,
    branchId: typeof params.branch === "string" ? (branches.some((b) => b.id === params.branch) ? params.branch : null) : globalBranch,
    userType: str(params.ut),
    q: str(params.q),
  };
  const { rows, more } = await listPeople(filter, page, { doctors: seeDoctors, users: seeUsers });
  const canAddUser = can(user, "users.manage");
  const canAddDoctor = can(user, "doctors.manage") || can(user, "doctors.manage_oncall");

  const qs = (p: number) => {
    const q = new URLSearchParams();
    if (filter.type) q.set("type", filter.type);
    q.set("branch", filter.branchId ?? "");
    if (filter.userType) q.set("ut", filter.userType);
    if (filter.q) q.set("q", filter.q);
    if (p > 1) q.set("page", String(p));
    return `/app/users?${q.toString()}`;
  };

  const addButton =
    canAddUser || canAddDoctor ? (
      <Button asChild>
        <Link href="/app/users/new">
          <Plus />
          Add person
        </Link>
      </Button>
    ) : null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <PageHeader title="People" description="Everyone in your organisation: doctors and staff, in one list." actions={addButton} />
      <SettingsShell user={user} activeHref="/app/users">
        <UsersTabs current="users" showRoles={can(user, "roles.view") || can(user, "roles.manage")} />

        {typeof params.created === "string" ? (
          <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
            Created <strong>{params.created}</strong>. Give them their username and temporary password; they will choose their own password the first time they sign in.
          </p>
        ) : null}
        {typeof params.saved === "string" ? (
          <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
            Saved <strong>{params.saved}</strong>.
          </p>
        ) : null}

        <PeopleFilters seeDoctors={seeDoctors} seeUsers={seeUsers} branches={branches} roles={roles} filter={filter} />

        {rows.length === 0 ? (
          <EmptyState
            title={page > 1 ? "No more people" : "Nobody matches"}
            description="Change the filters, or add a doctor or a staff member."
            action={page > 1 ? undefined : addButton}
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Branches</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => {
                const href = p.kind === "doctor" ? `/app/doctors/${p.id}` : `/app/users/${p.id}`;
                const canDelete =
                  p.kind === "doctor" ? can(user, "doctors.delete") : can(user, "users.delete") && p.id !== user.userId;
                return (
                  <TableRow key={`${p.kind}-${p.id}`} data-inactive={!p.isActive}>
                    <TableCell>
                      <Link href={href} className="font-medium text-foreground underline-offset-4 hover:underline">
                        {p.name}
                      </Link>
                      <div className="font-mono text-xs text-muted-foreground">
                        {p.sub}
                        {p.employeeId ? ` · ${p.employeeId}` : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={p.kind === "doctor" ? "positive" : p.isEntityAdmin ? "positive" : "neutral"}>{p.typeLabel}</Badge>
                        {p.roleName ? <span className="text-sm">{p.roleName}</span> : null}
                        {p.isApprover ? <Badge>Approver</Badge> : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">{p.branchNames.length ? p.branchNames.join(", ") : "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {p.isActive ? <Badge tone="positive">Active</Badge> : <Badge>Inactive</Badge>}
                        {p.awaitingFirstSignIn ? <Badge tone="warning">Awaiting first sign-in</Badge> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <RowActions
                        editHref={href}
                        name={p.name}
                        onDelete={canDelete ? (p.kind === "doctor" ? deleteDoctorAction : deleteUserAction).bind(null, p.id) : undefined}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <Pager page={page} more={more} href={qs} />
      </SettingsShell>
    </div>
  );
}
