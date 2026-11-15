import { addDays, isIsoDate } from "@/lib/dates";

import { isReportKey, MAX_DAYS, type ReportKey } from "./data";

function lastOfMonth(first: string): string {
  const d = new Date(`${first}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}

type Params = Record<string, string | string[] | undefined>;

const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** Report, branch and date range from the query string, with this month as the default. */
export function readReportParams(params: Params, today: string, branchIds: string[]) {
  const report: ReportKey = isReportKey(str(params.report)) ? (str(params.report) as ReportKey) : "scheduled-hours";
  const branchId = branchIds.includes(str(params.branch)) ? str(params.branch) : null;
  const monthStart = `${today.slice(0, 7)}-01`;
  let from = isIsoDate(str(params.from)) ? str(params.from) : monthStart;
  let to = isIsoDate(str(params.to)) ? str(params.to) : lastOfMonth(monthStart);
  if (to < from) [from, to] = [to, from];
  let clipped = false;
  if (addDays(from, MAX_DAYS - 1) < to) {
    to = addDays(from, MAX_DAYS - 1);
    clipped = true;
  }
  return { report, branchId, from, to, clipped };
}

export function reportQuery(p: { report: string; branchId: string | null; from: string; to: string }) {
  const q = new URLSearchParams({ report: p.report, from: p.from, to: p.to });
  if (p.branchId) q.set("branch", p.branchId);
  return q.toString();
}
