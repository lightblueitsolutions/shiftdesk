import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listCheckinLocations } from "@/lib/branches/checkin-locations";
import { getBranch, listManagerCandidates } from "@/lib/branches/data";
import { getAttendanceDefaults } from "@/lib/settings/data";

import { BranchForm } from "../branch-form";
import { CheckinLocations } from "../checkin-locations";

export const instant = false;

export const metadata: Metadata = { title: "Edit branch" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditBranchPage({ params }: PageProps<"/app/branches/[id]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "branches.view")) return <AccessDenied />;

  const { id } = await params;
  // A malformed id would otherwise reach Postgres as a cast error.
  if (!UUID.test(id)) notFound();

  // RLS returns nothing for another tenant's branch, so this also covers a
  // user guessing at ids outside their organisation.
  const branch = await getBranch(id);
  if (!branch) notFound();

  const canManage = can(user, "branches.manage");
  const [managers, orgDefaults] = canManage
    ? await Promise.all([listManagerCandidates(), getAttendanceDefaults(user.entity.id)])
    : [[], null];
  const checkinLocations = await listCheckinLocations(branch.id);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title={branch.fullName}
        description={canManage ? undefined : "You can view this branch but not edit it."}
        backTo="/app/branches"
        backLabel="Branches"
      />
      {canManage ? (
        <BranchForm key={JSON.stringify(branch)} branch={branch} managers={managers} orgDefaults={orgDefaults!} />
      ) : (
        <dl className="grid gap-4 rounded-lg border p-6 text-sm sm:grid-cols-2">
          {[
            ["Short name", branch.shortName],
            ["Branch code", branch.branchCode],
            ["Address", branch.address],
            ["Phone", branch.phone],
            ["Email", branch.email],
            ["Status", branch.isActive ? "Active" : "Inactive"],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      )}
      {canManage ? <CheckinLocations branchId={branch.id} locations={checkinLocations} /> : null}
    </div>
  );
}
