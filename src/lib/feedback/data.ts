import "server-only";

import { createClient } from "@/lib/supabase/server";

export type FeedbackKind = "complaint" | "review";

export const CATEGORIES: Record<FeedbackKind, string[]> = {
  complaint: ["Punctuality", "Patient handling", "Clinical conduct", "Communication", "Behaviour with staff", "Documentation", "Other"],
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

export async function listFeedback(kind: FeedbackKind | null, doctorId: string | null): Promise<FeedbackRow[]> {
  const supabase = await createClient();
  let q = supabase.from("doctor_feedback").select(COLUMNS).order("created_at", { ascending: false }).limit(300);
  if (kind) q = q.eq("kind", kind);
  if (doctorId) q = q.eq("doctor_id", doctorId);
  const { data, error } = await q;
  if (error) throw new Error(`Could not load feedback: ${error.message}`);
  return ((data ?? []) as unknown as Raw[]).map(toRow);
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
