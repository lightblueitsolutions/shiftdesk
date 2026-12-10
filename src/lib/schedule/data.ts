import "server-only";

import { addDays } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export type DayType = "working" | "weekly_off" | "off_day" | "leave";

export type ShiftCell = {
  id: string;
  doctorId: string;
  branchId: string | null;
  branchName: string | null;
  date: string;
  start: string | null;
  end: string | null;
  dayType: DayType;
  source: string;
  published: boolean;
  note: string | null;
};

export type RosterDoctor = {
  id: string;
  fullName: string;
  category: "permanent" | "on_call";
  hasTemplate: boolean;
};

export type Week = {
  days: string[];
  doctors: RosterDoctor[];
  shifts: ShiftCell[];
  drafts: number;
};

export type BranchOption = { id: string; name: string };

export async function listActiveBranches(): Promise<BranchOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("branches")
    .select("id, short_name")
    .eq("is_active", true)
    .order("short_name");
  return (data ?? []).map((b) => ({ id: b.id, name: b.short_name }));
}

/**
 * One roster week. With a branch chosen, it lists the doctors assigned to that
 * branch and only the shifts held there (plus their off days, which belong to
 * no branch). RLS has already narrowed both to the caller's branches.
 */
export async function getWeek(monday: string, branchId: string | null, length = 7): Promise<Week> {
  const supabase = await createClient();
  const days = Array.from({ length }, (_, i) => addDays(monday, i));

  let doctorQuery = supabase
    .from("doctors")
    .select("id, full_name, category_code, shift_templates(id, is_active), doctor_branches!inner(branch_id)")
    .eq("is_active", true)
    .order("category_code")
    .order("full_name");
  if (branchId) doctorQuery = doctorQuery.eq("doctor_branches.branch_id", branchId);

  let shiftQuery = supabase
    .from("shifts")
    .select("id, doctor_id, branch_id, shift_date, start_time, end_time, day_type, source, publish_status, note")
    .gte("shift_date", days[0])
    .lte("shift_date", days[days.length - 1])
    .order("start_time", { nullsFirst: true })
    .limit(5000);
  if (branchId) shiftQuery = shiftQuery.or(`branch_id.eq.${branchId},branch_id.is.null`);

  const [{ data: doctors, error }, { data: shifts, error: shiftError }, branches] = await Promise.all([
    doctorQuery,
    shiftQuery,
    listActiveBranches(),
  ]);
  if (error) throw new Error(`Could not load doctors: ${error.message}`);
  if (shiftError) throw new Error(`Could not load shifts: ${shiftError.message}`);

  const name = new Map(branches.map((b) => [b.id, b.name]));
  const rosterDoctors: RosterDoctor[] = (doctors ?? []).map((d) => ({
    id: d.id,
    fullName: d.full_name,
    category: d.category_code as RosterDoctor["category"],
    hasTemplate: (d.shift_templates ?? []).some((t) => t.is_active),
  }));
  const shown = new Set(rosterDoctors.map((d) => d.id));

  const cells: ShiftCell[] = (shifts ?? [])
    .filter((s) => shown.has(s.doctor_id))
    .map((s) => ({
      id: s.id,
      doctorId: s.doctor_id,
      branchId: s.branch_id,
      branchName: s.branch_id ? (name.get(s.branch_id) ?? null) : null,
      date: s.shift_date,
      start: s.start_time?.slice(0, 5) ?? null,
      end: s.end_time?.slice(0, 5) ?? null,
      dayType: s.day_type as DayType,
      source: s.source,
      published: s.publish_status === "published",
      note: s.note,
    }));

  return {
    days,
    doctors: rosterDoctors,
    shifts: cells,
    drafts: cells.filter((c) => !c.published).length,
  };
}

export type TemplateDay = {
  dayOfWeek: number;
  isWeeklyOff: boolean;
  branchId: string | null;
  start: string | null;
  end: string | null;
};

export type TemplateDoctor = {
  id: string;
  fullName: string;
  category: "permanent" | "on_call";
  homeBranchId: string | null;
  branchIds: string[];
  templateActive: boolean;
  /** Indexed 0 (Sunday) to 6; null where the day was never set. */
  days: (TemplateDay | null)[];
};

export async function getTemplate(doctorId: string): Promise<TemplateDoctor | null> {
  const supabase = await createClient();
  const { data: d } = await supabase
    .from("doctors")
    .select(
      "id, full_name, category_code, home_branch_id, doctor_branches(branch_id), shift_templates(id, is_active, shift_template_days(week_index, day_of_week, is_weekly_off, branch_id, start_time, end_time))",
    )
    .eq("id", doctorId)
    .maybeSingle();
  if (!d) return null;

  const template = d.shift_templates?.[0] ?? null;
  const days: (TemplateDay | null)[] = Array(7).fill(null);
  for (const td of template?.shift_template_days ?? []) {
    if (td.week_index !== 0) continue;
    days[td.day_of_week] = {
      dayOfWeek: td.day_of_week,
      isWeeklyOff: td.is_weekly_off,
      branchId: td.branch_id,
      start: td.start_time?.slice(0, 5) ?? null,
      end: td.end_time?.slice(0, 5) ?? null,
    };
  }

  return {
    id: d.id,
    fullName: d.full_name,
    category: d.category_code as TemplateDoctor["category"],
    homeBranchId: d.home_branch_id,
    branchIds: (d.doctor_branches ?? []).map((b) => b.branch_id),
    templateActive: template?.is_active ?? true,
    days,
  };
}

export type ShiftDetail = {
  id: string | null;
  doctorId: string;
  doctorName: string;
  doctorMobile: string;
  doctorBranchIds: string[];
  doctorCategory: "on_call" | "permanent";
  date: string;
  branchId: string | null;
  start: string | null;
  end: string | null;
  dayType: DayType;
  source: string | null;
  published: boolean;
  note: string | null;
};

/** One doctor-day, for the shift editor. `shiftId` wins when given. */
export async function getShiftDetail(
  doctorId: string,
  date: string,
  shiftId: string | null,
): Promise<ShiftDetail | null> {
  const supabase = await createClient();
  const [{ data: doctor }, { data: shift }] = await Promise.all([
    supabase
      .from("doctors")
      .select("id, full_name, mobile, category_code, home_branch_id, doctor_branches(branch_id)")
      .eq("id", doctorId)
      .maybeSingle(),
    shiftId
      ? supabase
          .from("shifts")
          .select("id, branch_id, shift_date, start_time, end_time, day_type, source, publish_status, note")
          .eq("id", shiftId)
          .eq("doctor_id", doctorId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!doctor) return null;
  if (shiftId && !shift) return null;

  return {
    id: shift?.id ?? null,
    doctorId: doctor.id,
    doctorName: doctor.full_name,
    doctorMobile: doctor.mobile,
    doctorBranchIds: (doctor.doctor_branches ?? []).map((b) => b.branch_id),
    doctorCategory: doctor.category_code as "on_call" | "permanent",
    date: shift?.shift_date ?? date,
    branchId: shift?.branch_id ?? doctor.home_branch_id ?? null,
    start: shift?.start_time?.slice(0, 5) ?? null,
    end: shift?.end_time?.slice(0, 5) ?? null,
    dayType: (shift?.day_type as DayType | undefined) ?? "working",
    source: shift?.source ?? null,
    published: shift?.publish_status === "published",
    note: shift?.note ?? null,
  };
}

export type DoctorOption = { id: string; name: string; branchIds: string[] };

/** Active doctors with their branches, for the "Add shift" doctor picker. */
export async function listRosterDoctors(): Promise<DoctorOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("doctors")
    .select("id, full_name, doctor_branches(branch_id)")
    .eq("is_active", true)
    .order("full_name")
    .limit(500);
  return (data ?? []).map((d) => ({ id: d.id, name: d.full_name, branchIds: (d.doctor_branches ?? []).map((b) => b.branch_id) }));
}

export type Timing = { branchId: string; label: string; start: string; end: string };

/**
 * Shift timings to pick from: each active preset's working hours, plus any
 * timing already rostered on `date`, de-duplicated per branch.
 */
export async function listTimings(date: string | null): Promise<Timing[]> {
  const supabase = await createClient();
  const [{ data: presets }, { data: shifts }] = await Promise.all([
    supabase.from("shift_presets").select("name, branch_id, days").eq("is_active", true).limit(200),
    date
      ? supabase.from("shifts").select("branch_id, start_time, end_time").eq("shift_date", date).eq("day_type", "working").limit(500)
      : Promise.resolve({ data: [] as { branch_id: string | null; start_time: string | null; end_time: string | null }[] }),
  ]);
  const out = new Map<string, Timing>();
  const add = (branchId: string | null, label: string, start: string | null, end: string | null) => {
    if (!branchId || !start || !end) return;
    const key = `${branchId}|${start.slice(0, 5)}|${end.slice(0, 5)}`;
    if (!out.has(key)) out.set(key, { branchId, label, start: start.slice(0, 5), end: end.slice(0, 5) });
  };
  const dow = date ? new Date(`${date}T00:00:00Z`).getUTCDay() : null;
  for (const p of presets ?? []) {
    const days = (p.days as { off?: boolean; start?: string; end?: string }[]) ?? [];
    const pick = dow !== null ? [days[dow]] : days;
    for (const d of pick) if (d && !d.off) add(p.branch_id, p.name, d.start ?? null, d.end ?? null);
  }
  for (const s of shifts ?? []) add(s.branch_id, "Already rostered", s.start_time, s.end_time);
  return [...out.values()].sort((a, b) => a.start.localeCompare(b.start));
}
