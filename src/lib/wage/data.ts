import "server-only";

import { createClient } from "@/lib/supabase/server";

export type FeeRow = {
  id: string;
  doctorId: string;
  doctorName: string;
  regularMinutes: number;
  otMinutes: number;
  hourlyRate: number;
  professionalFee: number;
  otherHeads: number;
  bonus: number;
  adhocDeduction: number;
  grossTotal: number;
  tdsRate: number;
  tds: number;
  credited: number;
  daysWorked: number;
  workableDays: number;
  otDays: number;
  latesWaived: number;
  latesDeducted: number;
  probableIncome: number;
  currentIncome: number;
};

export type Period = {
  id: string | null;
  status: "open" | "locked" | "none";
  generatedAt: string | null;
  rows: FeeRow[];
};

const n = (v: unknown) => Number(v ?? 0);

const FEE_COLUMNS =
  "id, doctor_id, regular_minutes, ot_minutes, hourly_rate, gross_professional_fee, other_heads_total, bonus_amount, adhoc_deduction, gross_total, tds_rate, tds_amount, amount_credited, days_worked, total_workable_days, ot_days, lates_waived, lates_deducted, probable_income, current_income, doctors(full_name)";

type FeeDb = Record<string, unknown> & { id: string; doctor_id: string; doctors: { full_name: string } | null };

function toFee(r: FeeDb): FeeRow {
  return {
    id: r.id,
    doctorId: r.doctor_id,
    doctorName: r.doctors?.full_name ?? "—",
    regularMinutes: n(r.regular_minutes),
    otMinutes: n(r.ot_minutes),
    hourlyRate: n(r.hourly_rate),
    professionalFee: n(r.gross_professional_fee),
    otherHeads: n(r.other_heads_total),
    bonus: n(r.bonus_amount),
    adhocDeduction: n(r.adhoc_deduction),
    grossTotal: n(r.gross_total),
    tdsRate: n(r.tds_rate),
    tds: n(r.tds_amount),
    credited: n(r.amount_credited),
    daysWorked: n(r.days_worked),
    workableDays: n(r.total_workable_days),
    otDays: n(r.ot_days),
    latesWaived: n(r.lates_waived),
    latesDeducted: n(r.lates_deducted),
    probableIncome: n(r.probable_income),
    currentIncome: n(r.current_income),
  };
}

export async function getPeriod(branchId: string, month: string): Promise<Period> {
  const supabase = await createClient();
  const { data: period } = await supabase
    .from("wage_periods")
    .select("id, status, generated_at")
    .eq("branch_id", branchId)
    .eq("period_month", `${month}-01`)
    .maybeSingle();
  if (!period) return { id: null, status: "none", generatedAt: null, rows: [] };

  const { data } = await supabase.from("fee_calculations").select(FEE_COLUMNS).eq("wage_period_id", period.id);
  const rows = ((data ?? []) as unknown as FeeDb[]).map(toFee).sort((a, b) => a.doctorName.localeCompare(b.doctorName));
  return { id: period.id, status: period.status as Period["status"], generatedAt: period.generated_at, rows };
}

export type LineItem = { id: string; label: string; amount: number; kind: "earning" | "deduction" };

export type FeeSlip = FeeRow & {
  branchId: string;
  branchName: string;
  month: string;
  periodId: string;
  locked: boolean;
  items: LineItem[];
  ytd: { professional: number; tds: number; net: number; otherHeads: number; fyLabel: string };
};

/** Indian financial year, April to March. */
export function financialYear(month: string): { start: string; end: string; label: string } {
  const [y, m] = month.split("-").map(Number);
  const startYear = m >= 4 ? y : y - 1;
  return {
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-01`,
    label: `FY ${startYear}–${String((startYear + 1) % 100).padStart(2, "0")}`,
  };
}

export async function getSlip(feeId: string): Promise<FeeSlip | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("fee_calculations")
    .select(`${FEE_COLUMNS}, branch_id, wage_period_id, wage_periods(period_month, status), branches(short_name), fee_line_items(id, label, amount, kind)`)
    .eq("id", feeId)
    .maybeSingle();
  if (!data) return null;
  const r = data as unknown as FeeDb & {
    branch_id: string;
    wage_period_id: string;
    wage_periods: { period_month: string; status: string } | null;
    branches: { short_name: string } | null;
    fee_line_items: { id: string; label: string; amount: number; kind: string }[] | null;
  };
  const month = (r.wage_periods?.period_month ?? "").slice(0, 7);
  const fy = financialYear(month);

  // YTD sums only locked (finalised) months of this financial year (spec §9).
  const { data: ytdRows } = await supabase
    .from("fee_calculations")
    .select("gross_professional_fee, tds_amount, amount_credited, other_heads_total, bonus_amount, wage_periods!inner(period_month, status)")
    .eq("doctor_id", r.doctor_id)
    .eq("wage_periods.status", "locked")
    .gte("wage_periods.period_month", fy.start)
    .lte("wage_periods.period_month", fy.end);
  const ytd = (ytdRows ?? []).reduce(
    (t, x) => ({
      professional: t.professional + n(x.gross_professional_fee),
      tds: t.tds + n(x.tds_amount),
      net: t.net + n(x.amount_credited),
      otherHeads: t.otherHeads + n(x.other_heads_total) + n(x.bonus_amount),
    }),
    { professional: 0, tds: 0, net: 0, otherHeads: 0 },
  );

  return {
    ...toFee(r),
    branchId: r.branch_id,
    branchName: r.branches?.short_name ?? "—",
    month,
    periodId: r.wage_period_id,
    locked: r.wage_periods?.status === "locked",
    items: (r.fee_line_items ?? []).map((i) => ({ id: i.id, label: i.label, amount: n(i.amount), kind: i.kind as LineItem["kind"] })),
    ytd: { ...ytd, fyLabel: fy.label },
  };
}

export type YtdRow = {
  doctorId: string;
  doctorName: string;
  months: number;
  professional: number;
  otherHeads: number;
  tds: number;
  net: number;
};

/**
 * Year-to-date per doctor for one financial year (spec section 9): only locked
 * months count, and free-text heads plus bonus are one "Other heads" lump.
 */
export async function ytdSummary(month: string, branchId: string | null): Promise<YtdRow[]> {
  const supabase = await createClient();
  const fy = financialYear(month);
  let query = supabase
    .from("fee_calculations")
    .select(
      "doctor_id, gross_professional_fee, tds_amount, amount_credited, other_heads_total, bonus_amount, doctors(full_name), wage_periods!inner(period_month, status)",
    )
    .eq("wage_periods.status", "locked")
    .gte("wage_periods.period_month", fy.start)
    .lte("wage_periods.period_month", fy.end)
    .limit(5000);
  if (branchId) query = query.eq("branch_id", branchId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the YTD summary: ${error.message}`);

  const by = new Map<string, YtdRow & { periods: Set<string> }>();
  for (const x of (data ?? []) as unknown as (Record<string, unknown> & {
    doctor_id: string;
    doctors: { full_name: string } | null;
    wage_periods: { period_month: string };
  })[]) {
    const row = by.get(x.doctor_id) ?? {
      doctorId: x.doctor_id,
      doctorName: x.doctors?.full_name ?? "—",
      months: 0,
      professional: 0,
      otherHeads: 0,
      tds: 0,
      net: 0,
      periods: new Set<string>(),
    };
    row.periods.add(x.wage_periods.period_month);
    row.months = row.periods.size;
    row.professional += n(x.gross_professional_fee);
    row.otherHeads += n(x.other_heads_total) + n(x.bonus_amount);
    row.tds += n(x.tds_amount);
    row.net += n(x.amount_credited);
    by.set(x.doctor_id, row);
  }
  return [...by.values()]
    .map((r) => ({ doctorId: r.doctorId, doctorName: r.doctorName, months: r.months, professional: r.professional, otherHeads: r.otherHeads, tds: r.tds, net: r.net }))
    .sort((a, b) => a.doctorName.localeCompare(b.doctorName));
}

export type MySlip = { id: string; month: string; branchName: string; net: number; gross: number };

/** A doctor's own finalised slips, newest first. Drafts stay with the office. */
export async function mySlips(doctorId: string): Promise<MySlip[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fee_calculations")
    .select("id, gross_total, amount_credited, branches(short_name), wage_periods!inner(period_month, status)")
    .eq("doctor_id", doctorId)
    .eq("wage_periods.status", "locked")
    .limit(60);
  if (error) throw new Error(`Could not load payslips: ${error.message}`);
  type R = {
    id: string;
    gross_total: number | string;
    amount_credited: number | string;
    branches: { short_name: string } | null;
    wage_periods: { period_month: string } | null;
  };
  return ((data ?? []) as unknown as R[])
    .map((r) => ({
      id: r.id,
      month: (r.wage_periods?.period_month ?? "").slice(0, 7),
      branchName: r.branches?.short_name ?? "—",
      gross: n(r.gross_total),
      net: n(r.amount_credited),
    }))
    .sort((a, b) => b.month.localeCompare(a.month));
}
