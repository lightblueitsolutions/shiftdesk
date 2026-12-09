import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";

import { AccessDenied } from "@/components/access-denied";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { listActiveBranches } from "@/lib/schedule/data";

export const instant = false;

export const metadata: Metadata = { title: "Payroll Export" };

export default async function PayrollExportPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "wage.view")) return <AccessDenied />;

  const branches = await listActiveBranches();
  const month = todayIn(user.entity.timezone).slice(0, 7);

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <PageHeader
        title="Payroll Export"
        description="One row per doctor for a branch and month, ready to import into your payroll or accounting system. Doctors whose fee calculation is switched off are left out."
      />
      {branches.length ? (
        <form method="get" action="/app/wage/export" className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-medium">Branch</span>
            <Select name="branch" defaultValue={branches[0].id} className="w-56" required>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium">Month</span>
            <Input type="month" name="month" defaultValue={month} className="w-44" required />
          </label>
          <Button type="submit">
            <Download />
            Download CSV
          </Button>
          <p className="basis-full text-muted-foreground">
            The file holds what the month&rsquo;s fee calculation shows in Wage &amp; Fee. Run the calculation there first; an
            empty month downloads only the header row.
          </p>
        </form>
      ) : (
        <EmptyState title="No branches" description="Add a branch first." />
      )}
    </div>
  );
}
