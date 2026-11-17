"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser } from "@/lib/auth/session";
import { parseCoordinates } from "@/lib/geo";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";

const addSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, "Give this location a name.")
    .max(60, "Keep the name under 60 characters."),
  coordinates: z
    .string()
    .trim()
    .min(1, "Paste a Google Maps link, or type \"latitude, longitude\"."),
  radiusMetres: z.coerce
    .number()
    .int("Use a whole number of metres.")
    .min(10, "20 m or more is more reliable with phone GPS.")
    .max(2000, "That is larger than any branch premises need."),
});

async function assertCanManage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "branches.manage")) {
    throw new Error("You do not have permission to edit branches.");
  }
  return user;
}

export async function addCheckinLocationAction(
  branchId: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  await assertCanManage();

  const parsed = addSchema.safeParse({
    label: String(formData.get("label") ?? ""),
    coordinates: String(formData.get("coordinates") ?? ""),
    radiusMetres: String(formData.get("radiusMetres") ?? ""),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fields: fieldErrors(parsed.error),
      values: formValues(formData),
    };
  }

  const coords = parseCoordinates(parsed.data.coordinates);
  if (!coords) {
    return {
      ok: false,
      error: "Could not find coordinates in that. Paste the full Google Maps link (not a shortened share link), or type \"latitude, longitude\" directly.",
      fields: { coordinates: "No coordinates found." },
      values: formValues(formData),
    };
  }

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase.from("branch_checkin_locations").insert({
    entity_id: user!.entity.id,
    branch_id: branchId,
    label: parsed.data.label,
    latitude: coords.lat,
    longitude: coords.lng,
    radius_metres: parsed.data.radiusMetres,
    is_active: true,
  });

  if (error) {
    return { ok: false, error: `Could not save the location: ${error.message}`, values: formValues(formData) };
  }

  revalidatePath(`/app/branches/${branchId}`);
  return { ok: true };
}

export async function toggleCheckinLocationAction(branchId: string, locationId: string, nextActive: boolean) {
  await assertCanManage();

  const supabase = await createClient();
  const { error } = await supabase
    .from("branch_checkin_locations")
    .update({ is_active: nextActive })
    .eq("id", locationId)
    .eq("branch_id", branchId);

  if (error) throw new Error(`Could not update the location: ${error.message}`);
  revalidatePath(`/app/branches/${branchId}`);
}

export async function deleteCheckinLocationAction(branchId: string, locationId: string) {
  await assertCanManage();

  const supabase = await createClient();
  const { error } = await supabase
    .from("branch_checkin_locations")
    .delete()
    .eq("id", locationId)
    .eq("branch_id", branchId);

  if (error) throw new Error(`Could not remove the location: ${error.message}`);
  revalidatePath(`/app/branches/${branchId}`);
}
