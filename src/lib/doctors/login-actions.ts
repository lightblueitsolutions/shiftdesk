"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { synthesiseLoginEmail, temporaryPassword, username, usernameTaken } from "@/lib/users/rules";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const schema = z.object({ username, password: temporaryPassword });

/**
 * Gives a Permanent doctor their own sign-in (spec §3). The login holds no
 * role: what a doctor sees comes from being linked to their doctor record
 * (My Schedule, Time Clock, Regularisation, their own leave, feedback shown
 * to them and their payslips), and RLS limits every one of those to their
 * own rows.
 */
export async function createDoctorLoginAction(
  doctorId: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const actor = await getCurrentUser();
  if (!actor) redirect("/sign-in");
  if (!can(actor, "users.manage") || !can(actor, "doctors.manage")) {
    return { ok: false, error: "Creating a doctor's login needs both user and doctor management rights." };
  }
  if (!UUID.test(doctorId)) return { ok: false, error: "That doctor no longer exists." };

  const echo = formValues(formData);
  delete echo.password;
  const parsed = schema.safeParse({
    username: String(formData.get("username") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values: echo };
  }
  const v = parsed.data;

  const supabase = await createClient();
  const [{ data: doctor }, { data: links }] = await Promise.all([
    supabase
      .from("doctors")
      .select("id, full_name, mobile, email, user_id, is_active, doctor_categories(can_have_login)")
      .eq("id", doctorId)
      .maybeSingle(),
    supabase.from("doctor_branches").select("branch_id").eq("doctor_id", doctorId),
  ]);
  if (!doctor) return { ok: false, error: "That doctor no longer exists." };
  if (doctor.user_id) return { ok: false, error: "This doctor already has a login." };
  if (!doctor.is_active) return { ok: false, error: "Reactivate the doctor before creating a login." };
  if (!doctor.doctor_categories?.can_have_login) {
    return { ok: false, error: "On-Call doctors do not get a login. Their schedule is shared with them by WhatsApp." };
  }

  const admin = createAdminClient();
  if (await usernameTaken(admin, v.username)) {
    return { ok: false, error: "Check the highlighted fields.", fields: { username: "That username is taken." }, values: echo };
  }

  // The doctor's email is contact data on their record; the sign-in uses a
  // synthetic address so the two never have to agree.
  const loginEmail = synthesiseLoginEmail(v.username, actor.entity.orgId);
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: loginEmail,
    password: v.password,
    email_confirm: true,
  });
  if (authError || !created.user) {
    return { ok: false, error: `Could not create the sign-in account: ${authError?.message ?? "unknown error"}`, values: echo };
  }

  // Permanent doctors who sign in get the built-in "Doctor – Permanent"
  // role, so the People list shows what they are.
  const { data: doctorRole } = await supabase.from("roles").select("id").eq("name", "Doctor – Permanent").eq("is_system", true).maybeSingle();

  const { data: row, error: insertError } = await supabase
    .from("users")
    .insert({
      entity_id: actor.entity.id,
      auth_user_id: created.user.id,
      username: v.username,
      email: loginEmail,
      full_name: doctor.full_name,
      phone: doctor.mobile,
      role_id: doctorRole?.id ?? null,
      is_entity_admin: false,
      is_approver: false,
      must_change_password: true,
    })
    .select("id")
    .single();
  if (insertError || !row) {
    await admin.auth.admin.deleteUser(created.user.id);
    return insertError?.code === "23505"
      ? { ok: false, error: "Check the highlighted fields.", fields: { username: "That username is taken." }, values: echo }
      : { ok: false, error: `Could not create the login: ${insertError?.message ?? "no row"}`, values: echo };
  }

  const branchIds = (links ?? []).map((l) => l.branch_id);
  if (branchIds.length) {
    await supabase
      .from("user_branches")
      .insert(branchIds.map((branch_id) => ({ entity_id: actor.entity.id, user_id: row.id, branch_id })));
  }

  // The category trigger re-checks login eligibility here.
  const { error: linkError } = await supabase.from("doctors").update({ user_id: row.id }).eq("id", doctorId);
  if (linkError) {
    return { ok: false, error: `The login was created but could not be linked to the doctor: ${linkError.message}`, values: echo };
  }

  revalidatePath(`/app/doctors/${doctorId}`);
  revalidatePath("/app/users", "layout");
  redirect(`/app/doctors/${doctorId}?notice=${encodeURIComponent(`Login created. ${doctor.full_name} signs in as ${v.username} and must change the password on first sign-in.`)}`);
}
