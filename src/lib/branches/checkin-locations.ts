import "server-only";

import { createClient } from "@/lib/supabase/server";

export type CheckinLocation = {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  radiusMetres: number;
  isActive: boolean;
};

/** Every check-in point configured for a branch, active first. */
export async function listCheckinLocations(branchId: string): Promise<CheckinLocation[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("branch_checkin_locations")
    .select("id, label, latitude, longitude, radius_metres, is_active")
    .eq("branch_id", branchId)
    .order("is_active", { ascending: false })
    .order("label");

  if (error) throw new Error(`Could not load check-in locations: ${error.message}`);

  return (data ?? []).map((row) => ({
    id: row.id,
    label: row.label,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    radiusMetres: row.radius_metres,
    isActive: row.is_active,
  }));
}
