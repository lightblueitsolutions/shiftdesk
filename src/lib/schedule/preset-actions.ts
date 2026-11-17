"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser } from "@/lib/auth/session";
import { WEEKDAYS } from "@/lib/dates";
import { formValues, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Creates or updates a named shift template, then (re)assigns it to the chosen doctors. */
export async function savePresetAction(presetId: string | null, _prev: FormState | null, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user || !can(user, "schedule.manage")) return { ok: false, error: "You do not have permission to edit shift templates." };
  const fail = (error: string, fields?: Record<string, string>): FormState => ({ ok: false, error, fields, values: formValues(formData) });

  const name = String(formData.get("name") ?? "").trim();
  const branchId = String(formData.get("branchId") ?? "");
  const isActive = formData.get("isActive") === "on";
  const doctorIds = formData.getAll("doctorIds").map(String);
  const fields: Record<string, string> = {};
  if (!name || name.length > 80) fields.name = "Give the template a name (up to 80 characters).";
  if (!branchId) fields.branchId = "Choose a branch.";

  const days = WEEKDAYS.map((_, dow) => {
    const off = formData.get(`d${dow}_off`) === "on";
    const start = String(formData.get(`d${dow}_start`) ?? "");
    const end = String(formData.get(`d${dow}_end`) ?? "");
    if (!off) {
      if (!TIME.test(start)) fields[`d${dow}_start`] = "Enter a start time.";
      if (!TIME.test(end) || start === end) fields[`d${dow}_end`] = "Enter an end time different from the start.";
    }
    return { off, start: off ? "" : start, end: off ? "" : end };
  });
  if (days.every((d) => d.off)) return fail("At least one day must be a working day.", fields);
  if (Object.keys(fields).length) return fail("Check the highlighted fields.", fields);

  const supabase = await createClient();
  const row = { name, branch_id: branchId, is_active: isActive, days };
  const id = presetId ?? crypto.randomUUID();
  const { error } = presetId
    ? await supabase.from("shift_presets").update(row).eq("id", presetId)
    : await supabase.from("shift_presets").insert({ ...row, id, entity_id: user.entity.id });
  if (error) {
    return fail(error.code === "23505" ? "Another shift template already has this name." : `Could not save: ${error.message}`, error.code === "23505" ? { name: "Already in use." } : undefined);
  }

  // Only doctors who work at this branch can take its template.
  const { data: allowed } = doctorIds.length
    ? await supabase.from("doctor_branches").select("doctor_id").eq("branch_id", branchId).in("doctor_id", doctorIds)
    : { data: [] as { doctor_id: string }[] };
  const assign = [...new Set((allowed ?? []).map((a) => a.doctor_id))];

  // Doctors no longer ticked keep their weekly pattern but lose the link.
  let unlink = supabase.from("shift_templates").update({ preset_id: null }).eq("preset_id", id);
  if (assign.length) unlink = unlink.not("doctor_id", "in", `(${assign.join(",")})`);
  await unlink;

  for (const doctorId of assign) {
    const { data: tpl, error: tplError } = await supabase
      .from("shift_templates")
      .upsert({ entity_id: user.entity.id, doctor_id: doctorId, preset_id: id, is_active: true }, { onConflict: "doctor_id" })
      .select("id")
      .single();
    if (tplError || !tpl) return fail(`Saved the template, but could not assign it: ${tplError?.message ?? "unknown error"}`);
    const { error: dayError } = await supabase.from("shift_template_days").upsert(
      days.map((d, dow) => ({
        entity_id: user.entity.id,
        template_id: tpl.id,
        day_of_week: dow,
        is_weekly_off: d.off,
        branch_id: d.off ? null : branchId,
        start_time: d.off ? null : d.start,
        end_time: d.off ? null : d.end,
      })),
      { onConflict: "template_id,day_of_week" },
    );
    if (dayError) return fail(`Saved the template, but could not assign it: ${dayError.message}`);
  }

  revalidatePath("/app/schedule", "layout");
  redirect(
    `/app/schedule/presets?notice=${encodeURIComponent(
      `Saved "${name}"${assign.length ? ` and applied it to ${assign.length} doctor${assign.length === 1 ? "" : "s"}. Use "Fill week from templates" to roster it.` : "."}`,
    )}`,
  );
}

export async function deletePresetAction(presetId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user || !can(user, "schedule.manage")) return { ok: false, error: "You do not have permission to delete shift templates." };
  const supabase = await createClient();
  const { error } = await supabase.from("shift_presets").delete().eq("id", presetId);
  if (error) return { ok: false, error: `Could not delete: ${error.message}` };
  revalidatePath("/app/schedule", "layout");
  return { ok: true };
}
