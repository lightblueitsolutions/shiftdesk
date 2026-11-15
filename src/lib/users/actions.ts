"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// ---------------------------------------------------------------- shared rules

/**
 * Usernames become part of a sign-in identity used across every organisation
 * on the platform, so the character set is kept to what survives being typed
 * on a phone keyboard and embedded in a synthetic email address.
 */
const username = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters.")
  .max(32, "Keep it under 32 characters.")
  .regex(/^[A-Za-z0-9._-]+$/, "Use only letters, numbers, dots, dashes and underscores.");

/** Blueprint §6: at least 8 characters, with a letter and a number. */
const temporaryPassword = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Keep it under 72 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).optional().transform((v) => v || null);

const userProfile = z.object({
  fullName: z.string().trim().min(2, "Enter the person's full name.").max(120, "Keep it under 120 characters."),
  phone: optionalText(20, "Keep the phone number under 20 characters."),
  roleId: z.string().trim().optional().transform((v) => v || null),
  isEntityAdmin: z.boolean(),
  isApprover: z.boolean(),
  branchIds: z.array(z.string().uuid()),
});

function readProfile(formData: FormData) {
  return {
    fullName: String(formData.get("fullName") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    roleId: String(formData.get("roleId") ?? ""),
    isEntityAdmin: formData.get("isEntityAdmin") === "on",
    isApprover: formData.get("isApprover") === "on",
    branchIds: formData.getAll("branchIds").map(String),
  };
}

async function requireManager(): Promise<CurrentUser | FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "users.manage")) {
    return { ok: false, error: "You do not have permission to manage users." };
  }
  return user;
}

function isFormState(value: CurrentUser | FormState): value is FormState {
  return "ok" in value;
}

/**
 * The role and branches chosen in the form, checked against what the caller
 * can see. RLS hides other organisations' rows, so an id that comes back
 * missing here is either stale or forged — either way it is refused, before
 * anything is written.
 */
async function checkReferences(
  roleId: string | null,
  branchIds: string[],
): Promise<Record<string, string> | null> {
  const supabase = await createClient();

  if (roleId) {
    const { data } = await supabase.from("roles").select("id").eq("id", roleId).maybeSingle();
    if (!data) return { roleId: "That role no longer exists." };
  }

  if (branchIds.length > 0) {
    const { data } = await supabase.from("branches").select("id").in("id", branchIds);
    if ((data ?? []).length !== new Set(branchIds).size) {
      return { branchIds: "One of the selected branches no longer exists." };
    }
  }

  return null;
}

/** Translate the database's guard-trigger refusals into plain sentences. */
function explain(error: { code?: string; message: string }, fallback: string) {
  if (error.code === "42501") return error.message.replace(/^.*?:\s*/, "") || fallback;
  return `${fallback}: ${error.message}`;
}

// ---------------------------------------------------------------- create

const createSchema = userProfile.extend({
  username,
  email: z
    .union([z.literal(""), z.email("Enter a valid email address.")])
    .optional()
    .transform((v) => v || null),
  password: temporaryPassword,
});

export async function createUserAction(
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireManager();
  if (isFormState(actor)) return actor;

  const echo = formValues(formData);
  delete echo.password; // never send a password back to the browser

  const parsed = createSchema.safeParse({
    ...readProfile(formData),
    username: String(formData.get("username") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values: echo };
  }
  const v = parsed.data;

  if (v.isEntityAdmin && !actor.isEntityAdmin) {
    return { ok: false, error: "Only an entity admin can create another entity admin.", values: echo };
  }

  const refError = await checkReferences(v.roleId, v.branchIds);
  if (refError) return { ok: false, error: "Check the highlighted fields.", fields: refError, values: echo };

  const admin = createAdminClient();

  // Usernames are unique across the whole platform, and RLS hides other
  // organisations' users, so availability can only be checked with the
  // service role. Only a yes/no comes back; no other tenant's data does.
  const { count } = await admin
    .from("users")
    .select("id", { count: "exact", head: true })
    .ilike("username", v.username.replace(/[\\%_]/g, "\\$&"));
  if ((count ?? 0) > 0) {
    return { ok: false, error: "Check the highlighted fields.", fields: { username: "That username is taken." }, values: echo };
  }

  // Many staff have no email of their own. Supabase Auth needs one, so a
  // synthetic address under the reserved .invalid TLD stands in — it can
  // never be delivered to, and it is never shown to anyone.
  const loginEmail =
    v.email ?? `${v.username.toLowerCase()}@${actor.entity.orgId}.users.shiftdesk.invalid`;

  // Created through the Auth admin API, never by INSERT into auth.users:
  // see "Never create an auth user with raw SQL" in the README.
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: loginEmail,
    password: v.password,
    email_confirm: true,
  });

  if (authError || !created.user) {
    const taken = authError?.message?.toLowerCase().includes("already");
    return taken
      ? { ok: false, error: "Check the highlighted fields.", fields: { email: "That email is already used by another account." }, values: echo }
      : { ok: false, error: `Could not create the sign-in account: ${authError?.message ?? "unknown error"}`, values: echo };
  }

  // The profile row is written as the signed-in admin, through RLS and the
  // guard trigger — the service role is used only for the auth account.
  const supabase = await createClient();
  const { data: row, error: insertError } = await supabase
    .from("users")
    .insert({
      entity_id: actor.entity.id,
      auth_user_id: created.user.id,
      username: v.username,
      email: loginEmail,
      full_name: v.fullName,
      phone: v.phone,
      role_id: v.roleId,
      is_entity_admin: v.isEntityAdmin,
      is_approver: v.isApprover,
      must_change_password: true,
    })
    .select("id")
    .single();

  if (insertError || !row) {
    // Do not leave an auth account behind with no profile: it could never
    // sign in, but it would hold the email address forever.
    await admin.auth.admin.deleteUser(created.user.id);
    if (insertError?.code === "23505") {
      return { ok: false, error: "Check the highlighted fields.", fields: { username: "That username is taken." }, values: echo };
    }
    return { ok: false, error: explain(insertError ?? { message: "no row" }, "Could not create the user"), values: echo };
  }

  if (v.branchIds.length > 0) {
    const { error: linkError } = await supabase.from("user_branches").insert(
      v.branchIds.map((branch_id) => ({ entity_id: actor.entity.id, user_id: row.id, branch_id })),
    );
    if (linkError) {
      return { ok: false, error: `The user was created, but their branches could not be saved: ${linkError.message}`, values: echo };
    }
  }

  revalidatePath("/app/users", "layout");
  redirect(`/app/users?created=${encodeURIComponent(v.username)}`);
}

// ---------------------------------------------------------------- update

const updateSchema = userProfile.extend({ isActive: z.boolean() });

export async function updateUserAction(
  userId: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireManager();
  if (isFormState(actor)) return actor;

  const echo = formValues(formData);
  const parsed = updateSchema.safeParse({
    ...readProfile(formData),
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values: echo };
  }
  const v = parsed.data;

  const refError = await checkReferences(v.roleId, v.branchIds);
  if (refError) return { ok: false, error: "Check the highlighted fields.", fields: refError, values: echo };

  const supabase = await createClient();

  // The guard trigger is the real enforcement; this only gives a clearer
  // message for the commonest attempt before the round trip.
  const isSelf = userId === actor.userId;

  const { error } = await supabase
    .from("users")
    .update({
      full_name: v.fullName,
      phone: v.phone,
      is_approver: v.isApprover,
      // Sending an unchanged value is harmless; the trigger compares values.
      role_id: v.roleId,
      is_entity_admin: v.isEntityAdmin,
      is_active: v.isActive,
    })
    .eq("id", userId);

  if (error) {
    return { ok: false, error: explain(error, isSelf ? "Could not save your account" : "Could not save the user"), values: echo };
  }

  // Replace the branch links: delete the ones no longer chosen, add the new.
  const { data: current } = await supabase.from("user_branches").select("branch_id").eq("user_id", userId);
  const before = new Set((current ?? []).map((l) => l.branch_id));
  const after = new Set(v.branchIds);
  const removed = [...before].filter((id) => !after.has(id));
  const added = [...after].filter((id) => !before.has(id));

  if (removed.length > 0) {
    const { error: delError } = await supabase
      .from("user_branches")
      .delete()
      .eq("user_id", userId)
      .in("branch_id", removed);
    if (delError) return { ok: false, error: `Saved, but branches could not be updated: ${delError.message}`, values: echo };
  }
  if (added.length > 0) {
    const { error: addError } = await supabase
      .from("user_branches")
      .insert(added.map((branch_id) => ({ entity_id: actor.entity.id, user_id: userId, branch_id })));
    if (addError) return { ok: false, error: `Saved, but branches could not be updated: ${addError.message}`, values: echo };
  }

  revalidatePath("/app/users", "layout");
  redirect("/app/users");
}

// ---------------------------------------------------------------- reset password

export async function resetPasswordAction(
  userId: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireManager();
  if (isFormState(actor)) return actor;

  const parsed = temporaryPassword.safeParse(String(formData.get("password") ?? ""));
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: { password: parsed.error.issues[0].message } };
  }

  const supabase = await createClient();

  // Read the target through RLS first: a user in another organisation simply
  // does not come back, so the service-role call below can only ever touch a
  // user the caller could already see.
  const { data: target } = await supabase
    .from("users")
    .select("id, auth_user_id, is_entity_admin")
    .eq("id", userId)
    .maybeSingle();

  if (!target?.auth_user_id) return { ok: false, error: "That user no longer exists." };
  if (target.is_entity_admin && !actor.isEntityAdmin) {
    return { ok: false, error: "Only an entity admin can reset an entity admin's password." };
  }

  // Flag first, through RLS and the guard trigger. If this is refused, the
  // password is never touched.
  const { error: flagError } = await supabase
    .from("users")
    .update({ must_change_password: true })
    .eq("id", userId);
  if (flagError) return { ok: false, error: explain(flagError, "Could not reset the password") };

  const { error } = await createAdminClient().auth.admin.updateUserById(target.auth_user_id, {
    password: parsed.data,
  });
  if (error) return { ok: false, error: `Could not reset the password: ${error.message}` };

  return { ok: true, message: "Password reset. They will be asked to choose a new one when they next sign in." };
}

// ---------------------------------------------------------------- roles

const roleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name.").max(60, "Keep it under 60 characters."),
  description: optionalText(300, "Keep the description under 300 characters."),
  permissionCodes: z.array(z.string()),
});

export async function saveRoleAction(
  roleId: string | null,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const actor = await getCurrentUser();
  if (!actor) redirect("/sign-in");
  if (!can(actor, "roles.manage")) {
    return { ok: false, error: "You do not have permission to manage roles." };
  }

  const echo = formValues(formData);
  const parsed = roleSchema.safeParse({
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
    permissionCodes: formData.getAll("permissionCodes").map(String),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values: echo };
  }
  const v = parsed.data;
  const supabase = await createClient();

  let id = roleId;
  if (id) {
    const { data: existing } = await supabase.from("roles").select("is_system").eq("id", id).maybeSingle();
    if (!existing) return { ok: false, error: "That role no longer exists." };
    // A system role's name is load-bearing for provisioning; only its
    // description and permissions are editable.
    const patch = existing.is_system
      ? { description: v.description }
      : { name: v.name, description: v.description };
    const { error } = await supabase.from("roles").update(patch).eq("id", id);
    if (error) {
      return error.code === "23505"
        ? { ok: false, error: "Check the highlighted fields.", fields: { name: "Another role already has this name." }, values: echo }
        : { ok: false, error: explain(error, "Could not save the role"), values: echo };
    }
  } else {
    const { data, error } = await supabase
      .from("roles")
      .insert({ entity_id: actor.entity.id, name: v.name, description: v.description })
      .select("id")
      .single();
    if (error || !data) {
      return error?.code === "23505"
        ? { ok: false, error: "Check the highlighted fields.", fields: { name: "Another role already has this name." }, values: echo }
        : { ok: false, error: explain(error ?? { message: "no row" }, "Could not create the role"), values: echo };
    }
    id = data.id;
  }

  const { data: current } = await supabase.from("role_permissions").select("permission_code").eq("role_id", id);
  const before = new Set((current ?? []).map((g) => g.permission_code));
  const after = new Set(v.permissionCodes);
  const removed = [...before].filter((c) => !after.has(c));
  const added = [...after].filter((c) => !before.has(c));

  if (removed.length > 0) {
    const { error } = await supabase
      .from("role_permissions")
      .delete()
      .eq("role_id", id)
      .in("permission_code", removed);
    if (error) return { ok: false, error: explain(error, "Could not update the permissions"), values: echo };
  }
  if (added.length > 0) {
    const { error } = await supabase
      .from("role_permissions")
      .insert(added.map((permission_code) => ({ entity_id: actor.entity.id, role_id: id!, permission_code })));
    if (error) return { ok: false, error: explain(error, "Could not update the permissions"), values: echo };
  }

  revalidatePath("/app/users", "layout");
  redirect("/app/users/roles");
}
