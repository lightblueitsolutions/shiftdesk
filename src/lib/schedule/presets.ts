import "server-only";

import { createClient } from "@/lib/supabase/server";

export type PresetDay = { off: boolean; start: string; end: string };

export type Preset = {
  id: string;
  name: string;
  branchId: string;
  branchName: string;
  isActive: boolean;
  /** Indexed 0 (Sunday) to 6. */
  days: PresetDay[];
  doctorIds: string[];
  /** Rotating two-week pattern: week 2's off days (0 = Sunday), or null for a plain weekly template. */
  week2Off: number[] | null;
  /** The Sunday that starts week 1 of the rotation. */
  cycleAnchor: string | null;
};

const blank = (): PresetDay[] =>
  Array.from({ length: 7 }, (_, dow) => ({ off: dow === 0, start: "09:00", end: "17:00" }));

function shape(raw: unknown): PresetDay[] {
  const arr = Array.isArray(raw) ? raw : [];
  return blank().map((d, i) => ({ ...d, ...(arr[i] as Partial<PresetDay> | undefined) }));
}

export async function listPresets(): Promise<Preset[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("shift_presets")
    .select("id, name, branch_id, is_active, days, week2_off_days, cycle_anchor, branches(short_name), shift_templates(doctor_id)")
    .order("name")
    .limit(200);
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    branchId: p.branch_id,
    branchName: p.branches?.short_name ?? "",
    isActive: p.is_active,
    days: shape(p.days),
    doctorIds: (p.shift_templates ?? []).map((t) => t.doctor_id),
    week2Off: p.week2_off_days,
    cycleAnchor: p.cycle_anchor,
  }));
}

export async function getPreset(id: string): Promise<Preset | null> {
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("shift_presets")
    .select("id, name, branch_id, is_active, days, week2_off_days, cycle_anchor, branches(short_name), shift_templates(doctor_id)")
    .eq("id", id)
    .maybeSingle();
  if (!p) return null;
  return {
    id: p.id,
    name: p.name,
    branchId: p.branch_id,
    branchName: p.branches?.short_name ?? "",
    isActive: p.is_active,
    days: shape(p.days),
    doctorIds: (p.shift_templates ?? []).map((t) => t.doctor_id),
    week2Off: p.week2_off_days,
    cycleAnchor: p.cycle_anchor,
  };
}

export const emptyPresetDays = blank;
