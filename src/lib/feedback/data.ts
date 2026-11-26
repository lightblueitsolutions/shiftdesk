import "server-only";

import { createClient } from "@/lib/supabase/server";

export type FeedbackKind = "complaint" | "review";

export const CATEGORIES: Record<FeedbackKind, string[]> = {
  complaint: ["Punctuality", "Waiting time", "Patient handling", "Clinical conduct", "Communication", "Behaviour with staff", "Documentation", "Other"],
  review: ["Patient care", "Punctuality", "Communication", "Teamwork", "Other"],
};

export type FeedbackRow = {
  id: string;
  kind: FeedbackKind;
  doctorId: string;
  doctorName: string;
  branchName: string;
  rating: number;
  category: string;
  categoryOther: string | null;
  comment: string | null;
  visibleToDoctor: boolean;
  submittedBy: string;
  createdAt: string;
};

const COLUMNS =
  "id, kind, doctor_id, rating, category, category_other, comment, is_visible_to_doctor, created_at, doctors(full_name), branches(short_name), submitter:users!doctor_feedback_submitted_by_fkey(full_name)";

type Raw = {
  id: string;
  kind: string;
  doctor_id: string;
  rating: number;
  category: string;
  category_other: string | null;
  comment: string | null;
  is_visible_to_doctor: boolean;
  created_at: string;
  doctors: { full_name: string } | null;
  branches: { short_name: string } | null;
  submitter: { full_name: string } | null;
};

const toRow = (r: Raw): FeedbackRow => ({
  id: r.id,
  kind: r.kind as FeedbackKind,
  doctorId: r.doctor_id,
  doctorName: r.doctors?.full_name ?? "—",
  branchName: r.branches?.short_name ?? "—",
  rating: r.rating,
  category: r.category,
  categoryOther: r.category_other,
  comment: r.comment,
  visibleToDoctor: r.is_visible_to_doctor,
  submittedBy: r.submitter?.full_name ?? "—",
  createdAt: r.created_at,
});

export const FEEDBACK_PAGE_SIZE = 50;

export async function listFeedback(
  kind: FeedbackKind | null,
  doctorId: string | null,
  page: number,
  branchId: string | null = null,
): Promise<{ rows: FeedbackRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (page - 1) * FEEDBACK_PAGE_SIZE;
  let q = supabase
    .from("doctor_feedback")
    .select(COLUMNS)
    .order("created_at", { ascending: false })
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + FEEDBACK_PAGE_SIZE);
  if (kind) q = q.eq("kind", kind);
  if (doctorId) q = q.eq("doctor_id", doctorId);
  if (branchId) q = q.eq("branch_id", branchId);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load feedback: ${error.message}`);
  const rows = (data ?? []) as unknown as Raw[];
  return { rows: rows.slice(0, FEEDBACK_PAGE_SIZE).map(toRow), more: rows.length > FEEDBACK_PAGE_SIZE };
}

export type FeedbackSummaryRow = { doctorId: string; doctorName: string; complaints: number; reviews: number; stars: number };

/**
 * Per-doctor complaint/review counts for the summary cards: narrow columns,
 * no joins, capped well above what one clinic accumulates between look-ins.
 * A true per-doctor aggregate (a view or RPC) is the next step if an entity
 * ever logs more than this in its lifetime.
 */
export async function feedbackSummary(branchId: string | null = null): Promise<FeedbackSummaryRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from("doctor_feedback")
    .select("doctor_id, kind, rating, doctors(full_name)")
    .order("created_at", { ascending: false })
    .limit(2000);
  if (branchId) q = q.eq("branch_id", branchId);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load feedback: ${error.message}`);
  const by = new Map<string, FeedbackSummaryRow>();
  for (const r of (data ?? []) as unknown as { doctor_id: string; kind: FeedbackKind; rating: number; doctors: { full_name: string } | null }[]) {
    const s = by.get(r.doctor_id) ?? { doctorId: r.doctor_id, doctorName: r.doctors?.full_name ?? "—", complaints: 0, reviews: 0, stars: 0 };
    if (r.kind === "complaint") s.complaints += 1;
    else {
      s.reviews += 1;
      s.stars += r.rating;
    }
    by.set(r.doctor_id, s);
  }
  return [...by.values()].sort((a, b) => b.complaints - a.complaints || a.doctorName.localeCompare(b.doctorName));
}

export async function getFeedback(id: string): Promise<FeedbackRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("doctor_feedback").select(COLUMNS).eq("id", id).maybeSingle();
  return data ? toRow(data as unknown as Raw) : null;
}

/** Every doctor with the branches they work at, for the "about whom, where" choice. */
export async function doctorBranchOptions(): Promise<{ doctorId: string; doctorName: string; branchId: string; branchName: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("doctors")
    .select("id, full_name, doctor_branches(branch_id, branches(short_name))")
    .eq("is_active", true)
    .order("full_name");
  return (data ?? []).flatMap((d) =>
    ((d.doctor_branches ?? []) as unknown as { branch_id: string; branches: { short_name: string } | null }[]).map((b) => ({
      doctorId: d.id,
      doctorName: d.full_name,
      branchId: b.branch_id,
      branchName: b.branches?.short_name ?? "—",
    })),
  );
}

export type MyFeedbackRow = {
  id: string;
  kind: FeedbackKind;
  rating: number;
  category: string;
  comment: string | null;
  branchName: string;
  createdAt: string;
};

/**
 * What a doctor sees about themself: reviews, and complaints a manager chose
 * to show. Nothing about who logged it or who chose to show it.
 */
export async function myFeedback(): Promise<MyFeedbackRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_feedback");
  if (error) throw new Error(`Could not load feedback: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    kind: r.kind as FeedbackKind,
    rating: r.rating,
    category: r.category === "Other" && r.category_other ? r.category_other : r.category,
    comment: r.comment,
    branchName: r.branch_name,
    createdAt: r.created_at,
  }));
}
