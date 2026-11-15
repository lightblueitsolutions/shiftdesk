import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { Badge, PageHeader } from "@/components/ui/page-header";
import { can, getCurrentUser } from "@/lib/auth/session";
import { getSlip } from "@/lib/wage/data";
import { hours, monthLabel, rupees } from "@/lib/wage/format";

import { Adjustments, PrintButton } from "./adjustments";

export const instant = false;

export const metadata: Metadata = { title: "Fee slip" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SlipPage({ params }: PageProps<"/app/wage/[feeId]">) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const staff = can(user, "wage.view");
  if (!staff && !user.doctorId) notFound();
  const { feeId } = await params;
  if (!UUID.test(feeId)) notFound();
  const slip = await getSlip(feeId);
  if (!slip) notFound();
  // A doctor sees their own slip once the month is final, never a draft.
  if (!staff && (slip.doctorId !== user.doctorId || !slip.locked)) notFound();

  const editable = can(user, "wage.manage") && !slip.locked;
  const line = (label: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-4 py-1.5 ${strong ? "font-semibold" : ""}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div data-print="hide">
        <PageHeader
          title={`Fee slip: ${slip.doctorName}`}
          description={`${slip.branchName}, ${monthLabel(slip.month)}`}
          backTo={staff ? `/app/wage?branch=${slip.branchId}&month=${slip.month}` : "/app/wage/mine"}
          backLabel={staff ? "Wage & Fee" : "My Payslips"}
          actions={<PrintButton />}
        />
      </div>

      <article className="rounded-lg border bg-card p-6 text-sm print:border-0 print:p-0">
        <header className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b pb-4">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{user.entity.name}</p>
            <h2 className="text-lg font-semibold">Professional fee statement</h2>
            <p className="text-muted-foreground">
              {slip.doctorName} · {slip.branchName} · {monthLabel(slip.month)}
            </p>
          </div>
          {slip.locked ? <Badge tone="positive">Final</Badge> : <Badge tone="warning">Draft, not final</Badge>}
        </header>

        <div className="grid gap-6 sm:grid-cols-2">
          <section>
            <h3 className="mb-1 font-medium">Attendance</h3>
            <dl className="divide-y">
              {line("Days worked", `${slip.daysWorked} of ${slip.workableDays}`)}
              {line("Regular hours", hours(slip.regularMinutes))}
              {line("OT hours", `${hours(slip.otMinutes)} (${slip.otDays} day${slip.otDays === 1 ? "" : "s"})`)}
              {line("Lates waived", String(slip.latesWaived))}
              {line("Lates deducted", String(slip.latesDeducted))}
              {line("Hourly rate", rupees(slip.hourlyRate))}
            </dl>
          </section>
          <section>
            <h3 className="mb-1 font-medium">Fee</h3>
            <dl className="divide-y">
              {line("Professional fee", rupees(slip.professionalFee))}
              {slip.items.filter((i) => i.kind === "earning").map((i) => line(i.label, rupees(i.amount)))}
              {slip.bonus ? line("Bonus", rupees(slip.bonus)) : null}
              {line("Gross", rupees(slip.grossTotal), true)}
              {line(`TDS (194J, ${slip.tdsRate}%)`, `− ${rupees(slip.tds)}`)}
              {slip.adhocDeduction ? line("Ad hoc deduction", `− ${rupees(slip.adhocDeduction)}`) : null}
              {slip.items.filter((i) => i.kind === "deduction").map((i) => line(i.label, `− ${rupees(i.amount)}`))}
              {line("Amount credited", rupees(slip.credited), true)}
            </dl>
          </section>
          <section>
            <h3 className="mb-1 font-medium">Income</h3>
            <dl className="divide-y">
              {line("Probable (full attendance)", rupees(slip.probableIncome))}
              {line("Current (after adjustments)", rupees(slip.currentIncome))}
            </dl>
          </section>
          <section>
            <h3 className="mb-1 font-medium">Year to date, {slip.ytd.fyLabel}</h3>
            <dl className="divide-y">
              {line("Professional fees", rupees(slip.ytd.professional))}
              {line("TDS", rupees(slip.ytd.tds))}
              {line("Net", rupees(slip.ytd.net))}
              {line("Other heads", rupees(slip.ytd.otherHeads))}
            </dl>
            <p className="mt-1 text-xs text-muted-foreground">Finalised months only.</p>
          </section>
        </div>
      </article>

      {/* Keyed on the slip only: the save itself changes the figures, and a
          data key would remount the form and swallow its confirmation. */}
      {editable ? <Adjustments key={slip.id} slip={slip} /> : null}
    </div>
  );
}
