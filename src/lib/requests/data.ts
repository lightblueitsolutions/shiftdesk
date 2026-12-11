import "server-only";

import { addDays } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type ShiftRef = {
  id: string;
  doctorId: string;
  doctorName: string;
  branchId: string;
  branchName: string;
  date: string;
  start: string;
  end: string;
};

type RawShift = {
  id: string;
  doctor_id: string;
  branch_id: string | null;
  shift_date: string;
  start_time: string | null;
  end_time: string | null;
  doctors?: { full_name: string; category_code?: string } | null;
  branches: { short_name: string } | null;
};

function shiftRef(s: RawShift | null, doctorName?: string): ShiftRef | null {
  if (!s) return null;
  return {
    id: s.id,
    doctorId: s.doctor_id,
    doctorName: doctorName ?? s.doctors?.full_name ?? "—",
    branchId: s.branch_id ?? "",
    branchName: s.branches?.short_name ?? "—",
    date: s.shift_date,
    start: (s.start_time ?? "").slice(0, 5),
    end: (s.end_time ?? "").slice(0, 5),
  };
}

/** Working shifts of Permanent doctors from today for three weeks: what can still change hands. */
export async function listUpcomingShifts(today: string, doctorId?: string): Promise<ShiftRef[]> {
  const supabase = await createClient();
  let q = supabase
    .from("shifts")
    .select(
      "id, doctor_id, branch_id, shift_date, start_time, end_time, doctors!inner(full_name, category_code), branches(short_name), attendance_records(actual_in_at)",
    )
    .eq("day_type", "working")
    .eq("doctors.category_code", "permanent")
    .gte("shift_date", today)
    .lte("shift_date", addDays(today, 21))
    .order("shift_date")
    .order("start_time")
    .limit(500);
  if (doctorId) q = q.eq("doctor_id", doctorId);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load shifts: ${error.message}`);
  // A shift with a check-in recorded can no longer change hands, so it is not offered.
  type WithAttendance = RawShift & { attendance_records: { actual_in_at: string | null } | { actual_in_at: string | null }[] | null };
  const checkedIn = (s: WithAttendance) =>
    [s.attendance_records].flat().some((a) => a && a.actual_in_at);
  return ((data ?? []) as unknown as WithAttendance[]).filter((s) => !checkedIn(s)).map((s) => shiftRef(s)!);
}

export async function getShiftRef(id: string): Promise<ShiftRef | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("shifts")
    .select("id, doctor_id, branch_id, shift_date, start_time, end_time, doctors(full_name), branches(short_name)")
    .eq("id", id)
    .eq("day_type", "working")
    .maybeSingle();
  return shiftRef(data as unknown as RawShift | null);
}

/** Active Permanent doctors assigned to a branch. */
export async function permanentDoctorsAt(branchId: string): Promise<{ id: string; name: string; mobile: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("doctors")
    .select("id, full_name, mobile, doctor_branches!inner(branch_id)")
    .eq("is_active", true)
    .eq("category_code", "permanent")
    .eq("doctor_branches.branch_id", branchId)
    .order("full_name");
  return (data ?? []).map((d) => ({ id: d.id, name: d.full_name, mobile: d.mobile }));
}

/** Each doctor's hourly rate at a branch, in force on `date` — for the WhatsApp open-shift message's pay rate. */
export async function hourlyRatesAt(branchId: string, doctorIds: string[], date: string): Promise<Map<string, number>> {
  if (doctorIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase
    .from("doctor_branch_rates")
    .select("doctor_id, hourly_rate, effective_from")
    .eq("branch_id", branchId)
    .in("doctor_id", doctorIds)
    .lte("effective_from", date)
    .or(`effective_to.is.null,effective_to.gte.${date}`)
    .order("effective_from", { ascending: false });
  const out = new Map<string, number>();
  for (const r of data ?? []) if (!out.has(r.doctor_id)) out.set(r.doctor_id, Number(r.hourly_rate));
  return out;
}

export type SwapStatus = "pending_counterparty" | "pending_approver" | "approved" | "rejected" | "withdrawn" | "expired";

export type SwapRow = {
  id: string;
  status: SwapStatus;
  requester: ShiftRef;
  counterpartyId: string;
  counterpartyName: string;
  counterpartyShift: ShiftRef | null;
  note: string | null;
  rejectionReason: string | null;
  expiresAt: string;
  createdAt: string;
};

const SWAP_COLUMNS =
  "id, status, note, rejection_reason, expires_at, created_at, requester_doctor_id, counterparty_doctor_id, requester:doctors!shift_swap_requests_requester_fkey(full_name), counterparty:doctors!shift_swap_requests_counterparty_fkey(full_name), rshift:shifts!shift_swap_requests_requester_shift_fkey(id, doctor_id, branch_id, shift_date, start_time, end_time, branches(short_name)), cshift:shifts!shift_swap_requests_counterparty_shift_fkey(id, doctor_id, branch_id, shift_date, start_time, end_time, branches(short_name))";

type RawSwap = {
  id: string;
  status: string;
  note: string | null;
  rejection_reason: string | null;
  expires_at: string;
  created_at: string;
  requester_doctor_id: string;
  counterparty_doctor_id: string;
  requester: { full_name: string } | null;
  counterparty: { full_name: string } | null;
  rshift: RawShift | null;
  cshift: RawShift | null;
};

function toSwap(r: RawSwap): SwapRow {
  const pending = r.status === "pending_counterparty" || r.status === "pending_approver";
  return {
    id: r.id,
    // A pending swap past its expiry is expired, whether or not anyone has touched it since.
    status: pending && Date.parse(r.expires_at) <= Date.now() ? "expired" : (r.status as SwapStatus),
    requester: shiftRef(r.rshift, r.requester?.full_name)!,
    counterpartyId: r.counterparty_doctor_id,
    counterpartyName: r.counterparty?.full_name ?? "—",
    counterpartyShift: shiftRef(r.cshift, r.counterparty?.full_name),
    note: r.note,
    rejectionReason: r.rejection_reason,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
  };
}

export const REQUESTS_PAGE_SIZE = 50;

export async function listSwaps(
  pending: boolean,
  page: number,
  branchId: string | null = null,
): Promise<{ rows: SwapRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (page - 1) * REQUESTS_PAGE_SIZE;
  let q = supabase
    .from("shift_swap_requests")
    .select(SWAP_COLUMNS)
    .order("created_at", { ascending: false })
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + REQUESTS_PAGE_SIZE);
  if (branchId) {
    // A swap has no branch_id of its own — it points at two shifts, which can
    // each carry a different branch — so the filter resolves through shifts
    // first and matches either side.
    const { data: shiftsAtBranch } = await supabase.from("shifts").select("id").eq("branch_id", branchId);
    const shiftIds = (shiftsAtBranch ?? []).map((s) => s.id);
    if (shiftIds.length === 0) return { rows: [], more: false };
    const list = shiftIds.join(",");
    q = q.or(`requester_shift_id.in.(${list}),counterparty_shift_id.in.(${list})`);
  }
  const { data, error } = await (pending
    ? q.in("status", ["pending_counterparty", "pending_approver"]).gt("expires_at", new Date().toISOString())
    : q);
  if (error) throw new Error(`Could not load swaps: ${error.message}`);
  const rows = (data ?? []) as unknown as RawSwap[];
  return { rows: rows.slice(0, REQUESTS_PAGE_SIZE).map(toSwap), more: rows.length > REQUESTS_PAGE_SIZE };
}

export async function getSwap(id: string): Promise<SwapRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("shift_swap_requests").select(SWAP_COLUMNS).eq("id", id).maybeSingle();
  return data ? toSwap(data as unknown as RawSwap) : null;
}

export type OfferStatus = "open" | "claimed" | "confirmed" | "withdrawn" | "expired";

export type OfferRow = {
  id: string;
  status: OfferStatus;
  shift: ShiftRef;
  note: string | null;
  expiresAt: string;
  createdAt: string;
  claims: { doctorId: string; name: string; status: "pending" | "won" | "lost" | "withdrawn" | "rejected"; claimedAt: string }[];
};

const OFFER_COLUMNS =
  "id, status, note, expires_at, created_at, shifts!shift_offers_shift_fkey(id, doctor_id, branch_id, shift_date, start_time, end_time, doctors(full_name), branches(short_name)), shift_offer_claims(doctor_id, status, claimed_at, doctors(full_name))";

type RawOffer = {
  id: string;
  status: string;
  note: string | null;
  expires_at: string;
  created_at: string;
  shifts: RawShift | null;
  shift_offer_claims: { doctor_id: string; status: string; claimed_at: string; doctors: { full_name: string } | null }[] | null;
};

function toOffer(r: RawOffer): OfferRow {
  const live = r.status === "open" || r.status === "claimed";
  return {
    id: r.id,
    status: live && Date.parse(r.expires_at) <= Date.now() ? "expired" : (r.status as OfferStatus),
    shift: shiftRef(r.shifts)!,
    note: r.note,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
    claims: (r.shift_offer_claims ?? [])
      .map((c) => ({
        doctorId: c.doctor_id,
        name: c.doctors?.full_name ?? "—",
        status: c.status as OfferRow["claims"][number]["status"],
        claimedAt: c.claimed_at,
      }))
      .sort((a, b) => a.claimedAt.localeCompare(b.claimedAt)),
  };
}

export async function listOffers(
  live: boolean,
  page: number,
  branchId: string | null = null,
): Promise<{ rows: OfferRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (page - 1) * REQUESTS_PAGE_SIZE;
  let q = supabase
    .from("shift_offers")
    .select(OFFER_COLUMNS)
    .order("created_at", { ascending: false })
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + REQUESTS_PAGE_SIZE);
  if (branchId) q = q.eq("branch_id", branchId);
  const { data, error } = await (live ? q.in("status", ["open", "claimed"]).gt("expires_at", new Date().toISOString()) : q);
  if (error) throw new Error(`Could not load offers: ${error.message}`);
  const rows = (data ?? []) as unknown as RawOffer[];
  return { rows: rows.slice(0, REQUESTS_PAGE_SIZE).map(toOffer), more: rows.length > REQUESTS_PAGE_SIZE };
}

export async function getOffer(id: string): Promise<OfferRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("shift_offers").select(OFFER_COLUMNS).eq("id", id).maybeSingle();
  return data ? toOffer(data as unknown as RawOffer) : null;
}

export async function requestSettings(entityId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("entities")
    .select("shift_swap_enabled, shift_offer_enabled, shift_swap_requires_counterparty_approval, shift_swap_requires_approver_approval")
    .eq("id", entityId)
    .maybeSingle();
  return {
    swapEnabled: data?.shift_swap_enabled ?? false,
    offerEnabled: data?.shift_offer_enabled ?? false,
    needsCounterparty: data?.shift_swap_requires_counterparty_approval ?? true,
    needsApprover: data?.shift_swap_requires_approver_approval ?? true,
  };
}
