import { NextResponse, type NextRequest } from "next/server";

import { can, getCurrentUser } from "@/lib/auth/session";
import { todayIn } from "@/lib/dates";
import { buildReport } from "@/lib/reports/data";
import { readReportParams } from "@/lib/reports/params";
import { listActiveBranches } from "@/lib/schedule/data";

/** Any report in the catalogue as CSV, for the same filters the page shows. */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !can(user, "reports.view")) return new NextResponse("Not found", { status: 404 });

  const branches = await listActiveBranches();
  const params = Object.fromEntries(request.nextUrl.searchParams.entries());
  const scope = readReportParams(params, todayIn(user.entity.timezone), branches.map((b) => b.id));
  const table = await buildReport(scope.report, scope, todayIn(user.entity.timezone));

  // Quote every cell, and neutralise a leading =+-@ so a name can't run as a spreadsheet formula.
  const cell = (v: string | number) => {
    if (typeof v === "number") return String(v);
    const s = v;
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  const lines = [table.columns, ...table.rows].map((row) => row.map(cell).join(","));
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${scope.report}-${scope.from}-to-${scope.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
