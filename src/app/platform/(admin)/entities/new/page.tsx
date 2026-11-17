import type { Metadata } from "next";

import { PageHeader } from "@/components/ui/page-header";
import { timeZones } from "@/lib/settings/zones";

import { TenantForm } from "./tenant-form";

export const instant = false;

export const metadata: Metadata = { title: "New tenant" };

export default function NewTenantPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageHeader
        title="New tenant"
        description="Creates the Entity, its first Branch, and the administrator login they'll sign in with."
        backTo="/platform"
        backLabel="Tenants"
      />
      <TenantForm zones={timeZones("Asia/Kolkata")} />
    </div>
  );
}
