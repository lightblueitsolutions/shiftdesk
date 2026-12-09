import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccessDenied } from "@/components/access-denied";
import { SettingsShell } from "@/components/settings/settings-shell";
import { PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { listIncentiveTypes } from "@/lib/wage/incentives";

import { AddIncentiveType, IncentiveTypeList } from "./incentive-types";

export const instant = false;

export const metadata: Metadata = { title: "Incentive Types" };

export default async function IncentiveTypesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "settings.wage.manage")) return <AccessDenied />;
  const types = await listIncentiveTypes({ withUsage: true });

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <PageHeader
        title="Incentive Types"
        description="Incentives paid on top of the shift fee, such as a home visit fee. Payroll staff pick from this list and enter the month's amount when finalising pay."
      />
      <SettingsShell user={user} activeHref="/app/settings/incentives">
        <AddIncentiveType key={types.length} />
        <IncentiveTypeList key={JSON.stringify(types)} types={types} />
        <p className="text-xs text-muted-foreground">
          Incentives are added to gross pay before TDS. Each one shows on the doctor&apos;s payslip as its own line with its
          year-to-date total. A type that has been paid can&apos;t be deleted, only archived, so past payslips keep it.
        </p>
      </SettingsShell>
    </div>
  );
}
