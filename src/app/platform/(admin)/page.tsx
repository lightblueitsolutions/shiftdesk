import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listEntities } from "@/lib/platform/data";

export const instant = false;

export const metadata: Metadata = { title: "Tenants" };

const TIER_LABEL: Record<string, string> = { desk: "Desk", ward: "Ward", campus: "Campus", enterprise: "Enterprise" };

export default async function PlatformDashboardPage({ searchParams }: PageProps<"/platform">) {
  const params = await searchParams;
  const entities = await listEntities();
  const createdOrgId = typeof params.created === "string" ? params.created : null;

  const addButton = (
    <Button asChild>
      <Link href="/platform/entities/new">
        <Plus />
        New tenant
      </Link>
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Tenants" description="Every clinic Entity provisioned on ShiftDesk (spec §15)." actions={addButton} />

      {createdOrgId ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          Tenant created — Org ID {createdOrgId}.
        </p>
      ) : null}

      {entities.length === 0 ? (
        <EmptyState title="No tenants yet" description="Provision the first clinic Entity to get started." action={addButton} />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tenant</TableHead>
              <TableHead>Org ID</TableHead>
              <TableHead>Branches</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entities.map((e) => (
              <TableRow key={e.id} data-inactive={!e.isActive}>
                <TableCell>
                  <div className="font-medium text-foreground">{e.legalName}</div>
                  {e.tradeName ? <div className="text-xs text-muted-foreground">{e.tradeName}</div> : null}
                </TableCell>
                <TableCell className="font-mono text-xs">{e.orgId}</TableCell>
                <TableCell>{e.branchCount}</TableCell>
                <TableCell>{TIER_LABEL[e.subscriptionTier] ?? e.subscriptionTier}</TableCell>
                <TableCell>
                  {!e.isActive ? (
                    <Badge>Inactive</Badge>
                  ) : e.subscriptionStatus === "active" ? (
                    <Badge tone="positive">Active</Badge>
                  ) : (
                    <Badge tone="warning">{e.subscriptionStatus}</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
