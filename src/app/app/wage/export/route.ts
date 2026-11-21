import { NextResponse, type NextRequest } from "next/server";

import { can, getCurrentUser } from "@/lib/auth/session";
import { getPeriod } from "@/lib/wage/data";

/** Payroll export (spec §9): one row per doctor, for an accounting system. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !can(user, "wage.view")) return new NextResponse("Not found", { status: 404 });

  const branch = request.nextUrl.searchParams.get("branch") ?? "";
  const month = request.nextUrl.searchParams.get("month") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(branch) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return new NextResponse("Bad request", { status: 400 });
  }

  const period = await getPeriod(branch, month);
  // One column per incentive type paid this month, so the file can be
  // imported line by line; the total column follows them.
  const types = new Map<string, string>();
  for (const r of period.rows) for (const i of r.incentives) if (!types.has(i.typeId)) types.set(i.typeId, i.label);
  const incentiveCols = [...types].sort((a, b) => a[1].localeCompare(b[1]));
  const header = [
    "Doctor", "Days worked", "Workable days", "Regular hours", "OT hours", "Lates waived", "Lates deducted",
    "Hourly rate", "Consultation fee", ...incentiveCols.map(([, label]) => label), "Incentives total", "Other heads", "Bonus",
    "Ad hoc deduction", "Gross", "TDS rate %", "TDS", "Amount credited",
  ];
  // Quote every cell, and neutralise a leading =+-@ so a name can't run as a spreadsheet formula.
  const cell = (v: string | number) => {
    const s = String(v);
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const lines = [header, ...period.rows.map((r) => [
    r.doctorName, r.daysWorked, r.workableDays, (r.regularMinutes / 60).toFixed(2), (r.otMinutes / 60).toFixed(2),
    r.latesWaived, r.latesDeducted, r.hourlyRate.toFixed(2), r.professionalFee.toFixed(2),
    ...incentiveCols.map(([id]) => {
      const line = r.incentives.find((i) => i.typeId === id);
      return line ? line.amount.toFixed(2) : "";
    }),
    r.incentivesTotal.toFixed(2), r.otherHeads.toFixed(2),
    r.bonus.toFixed(2), r.adhocDeduction.toFixed(2), r.grossTotal.toFixed(2), r.tdsRate, r.tds.toFixed(2), r.credited.toFixed(2),
  ])].map((row) => row.map(cell).join(","));

  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fees-${month}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
