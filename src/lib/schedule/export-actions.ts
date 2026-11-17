"use server";

import { can, getCurrentUser } from "@/lib/auth/session";
import { addDays, isIsoDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type ExportBranch = { id: string; name: string; fullName: string; code: string | null; location: string | null };

export type ExportRow = {
  date: string;
  doctorId: string;
  doctorName: string;
  branchId: string | null;
  dayType: string;
  start: string | null;
  end: string | null;
  /** A shift template's name when the timing matches one, else "Custom shift". */
  shiftName: string | null;
  published: boolean;
};

export type ExportData = {
  from: string;
  to: string;
  mode: "branch" | "doctor";
  entityName: string;
  generatedBy: string;
  branches: ExportBranch[];
  doctorName: string | null;
  rows: ExportRow[];
};

const MAX_DAYS = 62;

/**
 * Everything one roster export needs, for one branch or one doctor over a
 * date range. Three queries, no loops: shifts, the doctors on them, and the
 * branches plus their templates (for naming each shift).
 */
export async function getExportDataAction(
  from: string,
  to: string,
  mode: "branch" | "doctor",
  id: string,
): Promise<{ ok: true; data: ExportData } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user || !can(user, "schedule.view")) return { ok: false, error: "You do not have permission to export the schedule." };
  if (!isIsoDate(from) || !isIsoDate(to) || to < from) return { ok: false, error: "Choose a valid from and to date." };
  if (to > addDays(from, MAX_DAYS - 1)) return { ok: false, error: `Export up to ${MAX_DAYS} days at a time.` };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: mode === "branch" ? "Choose a branch." : "Choose a doctor." };

  const supabase = await createClient();
  let q = supabase
    .from("shifts")
    .select("doctor_id, branch_id, shift_date, start_time, end_time, day_type, publish_status")
    .gte("shift_date", from)
    .lte("shift_date", to)
    .order("shift_date")
    .order("start_time")
    .limit(5000);
  q = mode === "branch" ? q.eq("branch_id", id).eq("day_type", "working") : q.eq("doctor_id", id);

  const [{ data: shifts, error }, { data: branchRows }, { data: presets }] = await Promise.all([
    q,
    supabase.from("branches").select("id, short_name, full_name, branch_code, address").limit(500),
    supabase.from("shift_presets").select("name, branch_id, days").eq("is_active", true).limit(500),
  ]);
  if (error) return { ok: false, error: `Could not load the schedule: ${error.message}` };

  const doctorIds = [...new Set([...(shifts ?? []).map((s) => s.doctor_id), ...(mode === "doctor" ? [id] : [])])];
  const { data: doctors } = doctorIds.length
    ? await supabase.from("doctors").select("id, full_name").in("id", doctorIds)
    : { data: [] as { id: string; full_name: string }[] };
  const nameOf = new Map((doctors ?? []).map((d) => [d.id, d.full_name]));

  // Template name by branch + exact timing; the same day's template wins, any day of it is next best.
  const named = new Map<string, string>();
  const namedAnyDay = new Map<string, string>();
  for (const p of presets ?? []) {
    const days = (p.days as { off?: boolean; start?: string; end?: string }[]) ?? [];
    days.forEach((d, dow) => {
      if (!d || d.off || !d.start || !d.end) return;
      const k = `${p.branch_id}|${d.start}|${d.end}`;
      if (!named.has(`${k}|${dow}`)) named.set(`${k}|${dow}`, p.name);
      if (!namedAnyDay.has(k)) namedAnyDay.set(k, p.name);
    });
  }

  const rows: ExportRow[] = (shifts ?? []).map((s) => {
    const start = s.start_time?.slice(0, 5) ?? null;
    const end = s.end_time?.slice(0, 5) ?? null;
    const k = `${s.branch_id}|${start}|${end}`;
    const dow = new Date(`${s.shift_date}T00:00:00Z`).getUTCDay();
    return {
      date: s.shift_date,
      doctorId: s.doctor_id,
      doctorName: nameOf.get(s.doctor_id) ?? "",
      branchId: s.branch_id,
      dayType: s.day_type,
      start,
      end,
      shiftName: s.day_type === "working" ? (named.get(`${k}|${dow}`) ?? namedAnyDay.get(k) ?? "Custom shift") : null,
      published: s.publish_status === "published",
    };
  });
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? "").localeCompare(b.start ?? "") || a.doctorName.localeCompare(b.doctorName));

  const used = new Set(mode === "branch" ? [id] : rows.map((r) => r.branchId).filter(Boolean));
  return {
    ok: true,
    data: {
      from,
      to,
      mode,
      entityName: user.entity.name,
      generatedBy: `${user.fullName} · ${user.username}`,
      branches: (branchRows ?? [])
        .filter((b) => used.has(b.id))
        .map((b) => ({ id: b.id, name: b.short_name, fullName: b.full_name, code: b.branch_code, location: b.address })),
      doctorName: mode === "doctor" ? (nameOf.get(id) ?? null) : null,
      rows,
    },
  };
}
