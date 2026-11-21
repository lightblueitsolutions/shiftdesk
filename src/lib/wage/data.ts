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
  /** Free-text earning heads only; incentives are counted separately. */
  otherHeads: number;
  incentivesTotal: number;
  /** Each incentive line on this run, by type. Filled where the caller asks for lines. */
  incentives: IncentiveLine[];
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

export type IncentiveLine = { id: string; typeId: string; label: string; amount: number };

const n = (v: unknown) => Number(v ?? 0);

const FEE_COLUMNS =
  "id, doctor_id, regular_minutes, ot_minutes, hourly_rate, gross_professional_fee, other_heads_total, incentives_total, bonus_amount, adhoc_deduction, gross_total, tds_rate, tds_amount, amount_credited, days_worked, total_workable_days, ot_days, lates_waived, lates_deducted, probable_income, current_income, doctors(full_name)";

type LineDb = { id: string; label: string; amount: number | string; kind: string; incentive_type_id: string | null };

type FeeDb = Record<string, unknown> & {
  id: string;
  doctor_id: string;
  doctors: { full_name: string } | null;
  fee_line_items?: LineDb[] | null;
};

const LINE_COLUMNS = "fee_line_items(id, label, amount, kind, incentive_type_id)";

function incentiveLines(lines: LineDb[] | null | undefined): IncentiveLine[] {
  return (lines ?? [])
    .filter((l) => l.incentive_type_id)
    .map((l) => ({ id: l.id, typeId: l.incentive_type_id!, label: l.label, amount: n(l.amount) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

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
    incentivesTotal: n(r.incentives_total),
    incentives: incentiveLines(r.fee_line_items),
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

  const { data } = await supabase.from("fee_calculations").select(`${FEE_COLUMNS}, ${LINE_COLUMNS}`).eq("wage_period_id", period.id);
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
  /** Free-text heads only; incentive lines are in `incentives`. */
  items: LineItem[];
  ytd: {
    professional: number;
    tds: number;
    net: number;
    otherHeads: number;
    incentives: number;
    /** Paid per incentive type, keyed by type id. */
    byIncentive: Record<string, number>;
    fyLabel: string;
  };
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
    .select(`${FEE_COLUMNS}, branch_id, wage_period_id, wage_periods(period_month, status), branches(short_name), ${LINE_COLUMNS}`)
    .eq("id", feeId)
    .maybeSingle();
  if (!data) return null;
  const r = data as unknown as FeeDb & {
    branch_id: string;
    wage_period_id: string;
    wage_periods: { period_month: string; status: string } | null;
    branches: { short_name: string } | null;
  };
  const month = (r.wage_periods?.period_month ?? "").slice(0, 7);
  const fy = financialYear(month);

  // YTD sums only locked (finalised) months of this financial year up to and
  // including this slip's month (spec §9), so an old slip keeps its own YTD.
  const through = `${month}-01`;
  const [{ data: ytdRows }, { data: incentiveRows }] = await Promise.all([
    supabase
      .from("fee_calculations")
      .select("gross_professional_fee, tds_amount, amount_credited, other_heads_total, incentives_total, bonus_amount, wage_periods!inner(period_month, status)")
      .eq("doctor_id", r.doctor_id)
      .eq("wage_periods.status", "locked")
      .gte("wage_periods.period_month", fy.start)
      .lte("wage_periods.period_month", through),
    supabase
      .from("fee_line_items")
      .select("incentive_type_id, amount, fee_calculations!inner(doctor_id, wage_periods!inner(period_month, status))")
      .not("incentive_type_id", "is", null)
      .eq("fee_calculations.doctor_id", r.doctor_id)
      .eq("fee_calculations.wage_periods.status", "locked")
      .gte("fee_calculations.wage_periods.period_month", fy.start)
      .lte("fee_calculations.wage_periods.period_month", through),
  ]);
  const ytd = (ytdRows ?? []).reduce(
    (t, x) => ({
      professional: t.professional + n(x.gross_professional_fee),
      tds: t.tds + n(x.tds_amount),
      net: t.net + n(x.amount_credited),
      otherHeads: t.otherHeads + n(x.other_heads_total) + n(x.bonus_amount),
      incentives: t.incentives + n(x.incentives_total),
    }),
    { professional: 0, tds: 0, net: 0, otherHeads: 0, incentives: 0 },
  );
  const byIncentive: Record<string, number> = {};
  for (const x of incentiveRows ?? []) {
    if (x.incentive_type_id) byIncentive[x.incentive_type_id] = (byIncentive[x.incentive_type_id] ?? 0) + n(x.amount);
  }

  return {
    ...toFee(r),
    branchId: r.branch_id,
    branchName: r.branches?.short_name ?? "—",
    month,
    periodId: r.wage_period_id,
    locked: r.wage_periods?.status === "locked",
    items: (r.fee_line_items ?? [])
      .filter((i) => !i.incentive_type_id)
      .map((i) => ({ id: i.id, label: i.label, amount: n(i.amount), kind: i.kind as LineItem["kind"] })),
    ytd: { ...ytd, byIncentive, fyLabel: fy.label },
  };
}

export type YtdRow = {
  doctorId: string;
  doctorName: string;
  months: number;
  professional: number;
  /** Paid per incentive type, keyed by type id. */
  incentives: Record<string, number>;
  otherHeads: number;
  tds: number;
  net: number;
};

export type YtdSummary = {
  rows: YtdRow[];
  /** Every incentive type paid in this year, for the column headers. */
  incentiveTypes: { id: string; label: string }[];
};

/**
 * Year-to-date per doctor for one financial year (spec section 9): only locked
 * months count. Incentives are reported per type; free-text heads plus bonus
 * stay one "Other heads" lump, since free-text labels can't be matched.
 */
export async function ytdSummary(month: string, branchId: string | null): Promise<YtdSummary> {
  const supabase = await createClient();
  const fy = financialYear(month);
  let query = supabase
    .from("fee_calculations")
    .select(
      "doctor_id, gross_professional_fee, tds_amount, amount_credited, other_heads_total, bonus_amount, doctors(full_name), wage_periods!inner(period_month, status), fee_line_items(label, amount, incentive_type_id)",
    )
    .eq("wage_periods.status", "locked")
    .gte("wage_periods.period_month", fy.start)
    .lte("wage_periods.period_month", fy.end)
    .limit(5000);
  if (branchId) query = query.eq("branch_id", branchId);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load the YTD summary: ${error.message}`);

  const by = new Map<string, YtdRow & { periods: Set<string> }>();
  const types = new Map<string, string>();
  for (const x of (data ?? []) as unknown as (Record<string, unknown> & {
    doctor_id: string;
    doctors: { full_name: string } | null;
    wage_periods: { period_month: string };
    fee_line_items: { label: string; amount: number | string; incentive_type_id: string | null }[] | null;
  })[]) {
    const row = by.get(x.doctor_id) ?? {
      doctorId: x.doctor_id,
      doctorName: x.doctors?.full_name ?? "—",
      months: 0,
      professional: 0,
      incentives: {},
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
    for (const l of x.fee_line_items ?? []) {
      if (!l.incentive_type_id) continue;
      row.incentives[l.incentive_type_id] = (row.incentives[l.incentive_type_id] ?? 0) + n(l.amount);
      if (!types.has(l.incentive_type_id)) types.set(l.incentive_type_id, l.label);
    }
    by.set(x.doctor_id, row);
  }
  return {
    rows: [...by.values()]
      .map(({ periods, ...r }) => (void periods, r))
      .sort((a, b) => a.doctorName.localeCompare(b.doctorName)),
    incentiveTypes: [...types].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label)),
  };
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
