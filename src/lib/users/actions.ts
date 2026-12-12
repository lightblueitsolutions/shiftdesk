"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { employeeId, synthesiseLoginEmail, temporaryPassword, username, usernameTaken } from "@/lib/users/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { optionalPhone } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

// ---------------------------------------------------------------- shared rules

const optionalText = (max: number, message: string) =>
  z.string().trim().max(max, message).optional().transform((v) => v || null);

const userProfile = z.object({
  fullName: z.string().trim().min(2, "Enter the person's full name.").max(120, "Keep it under 120 characters."),
  phone: optionalPhone,
  employeeId,
  roleId: z.string().trim().optional().transform((v) => v || null),
  isEntityAdmin: z.boolean(),
  isApprover: z.boolean(),
  branchIds: z.array(z.string().uuid()),
  // §5.7, creator-facing fields only (Part 1 — see the PR body). The actual
  // meaning of these two booleans is finished server-side in
  // applyTwoFactorPolicy, against the chosen role's two_factor_mode: a
  // submitted value that fights the role's mode (e.g. off under a
  // "mandatory" role) is never trusted as-is.
  twoFactorOn: z.boolean(),
  twoFactorLocked: z.boolean(),
});

function readProfile(formData: FormData) {
  return {
    fullName: String(formData.get("fullName") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    employeeId: String(formData.get("employeeId") ?? ""),
    roleId: String(formData.get("roleId") ?? ""),
    isEntityAdmin: formData.get("isEntityAdmin") === "on",
    isApprover: formData.get("isApprover") === "on",
    branchIds: formData.getAll("branchIds").map(String),
    twoFactorOn: formData.get("twoFactorOn") === "on",
    twoFactorLocked: formData.get("twoFactorLocked") === "on",
  };
}

/**
 * §5.7's combination rules, enforced server-side rather than trusted from
 * the form: under a "mandatory" role two-factor is always on and always
 * locked; under "off" it is always off; only under "optional" does the
 * creator's choice (on/off, and whether the user may turn it off) stand.
 */
async function applyTwoFactorPolicy(
  roleId: string | null,
  wanted: { twoFactorOn: boolean; twoFactorLocked: boolean },
): Promise<{ two_factor_on: boolean; two_factor_locked: boolean }> {
  if (!roleId) return { two_factor_on: false, two_factor_locked: false };
  const supabase = await createClient();
  const { data: role } = await supabase.from("roles").select("two_factor_mode").eq("id", roleId).maybeSingle();
  const mode = role?.two_factor_mode ?? "off";
  if (mode === "mandatory") return { two_factor_on: true, two_factor_locked: true };
  if (mode === "off") return { two_factor_on: false, two_factor_locked: false };
  return { two_factor_on: wanted.twoFactorOn, two_factor_locked: wanted.twoFactorLocked };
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
  currentRoleId: string | null = null,
): Promise<Record<string, string> | null> {
  const supabase = await createClient();

  if (roleId) {
    const { data } = await supabase.from("roles").select("id").eq("id", roleId).maybeSingle();
    if (!data) return { roleId: "That role no longer exists." };
    // BUG-04: you can only give a role whose permissions you hold yourself.
    // The database refuses it too; this just says so next to the field.
    if (roleId !== currentRoleId) {
      const { data: grantable } = await supabase.rpc("can_grant_role", { p_role_id: roleId });
      if (!grantable) return { roleId: "This role has permissions you don't hold, so you can't give it." };
    }
  }

  if (branchIds.length > 0) {
    const { data } = await supabase.from("branches").select("id").in("id", branchIds);
    if ((data ?? []).length !== new Set(branchIds).size) {
      return { branchIds: "One of the selected branches no longer exists." };
    }
  }

  return null;
}

const OUTRANKED = "This person's role has permissions you don't hold, so you can't change their account.";

/** BUG-04: the target's role (and admin flag) are within the caller's own. */
async function canManage(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("can_manage_user", { p_user_id: userId });
  return data === true;
}

/** Translate the database's guard-trigger refusals into plain sentences. */
function explain(error: { code?: string; message: string }, fallback: string) {
  if (error.code === "42501") return error.message.replace(/^.*?:\s*/, "") || fallback;
  return `${fallback}: ${error.message}`;
}

/**
 * A 23505 on the users table can come from either unique index. The
 * Postgres error names the index, so that is enough to tell them apart
 * without a second round trip.
 */
function duplicateField(error: { message: string }): "username" | "employeeId" {
  return error.message.includes("employee_id") ? "employeeId" : "username";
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

  if (await usernameTaken(admin, v.username)) {
    return { ok: false, error: "Check the highlighted fields.", fields: { username: "That username is taken." }, values: echo };
  }

  const loginEmail = v.email ?? synthesiseLoginEmail(v.username, actor.entity.orgId);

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
  const twoFactor = await applyTwoFactorPolicy(v.roleId, v);
  const { data: row, error: insertError } = await supabase
    .from("users")
    .insert({
      entity_id: actor.entity.id,
      auth_user_id: created.user.id,
      username: v.username,
      email: loginEmail,
      full_name: v.fullName,
      phone: v.phone,
      employee_id: v.employeeId,
      role_id: v.roleId,
      is_entity_admin: v.isEntityAdmin,
      is_approver: v.isApprover,
      must_change_password: true,
      ...twoFactor,
    })
    .select("id")
    .single();

  if (insertError || !row) {
    // Do not leave an auth account behind with no profile: it could never
    // sign in, but it would hold the email address forever.
    await admin.auth.admin.deleteUser(created.user.id);
    if (insertError?.code === "23505") {
      const field = duplicateField(insertError);
      return {
        ok: false,
        error: "Check the highlighted fields.",
        fields: { [field]: field === "username" ? "That username is taken." : "That employee ID is already used in this organisation." },
        values: echo,
      };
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

  const supabase = await createClient();

  // The guard trigger is the real enforcement; this only gives a clearer
  // message for the commonest attempt before the round trip.
  const isSelf = userId === actor.userId;

  const { data: target } = await supabase.from("users").select("role_id").eq("id", userId).maybeSingle();
  if (!target) return { ok: false, error: "That user no longer exists.", values: echo };
  if (!isSelf && !(await canManage(userId))) return { ok: false, error: OUTRANKED, values: echo };

  const refError = await checkReferences(v.roleId, v.branchIds, target.role_id);
  if (refError) return { ok: false, error: "Check the highlighted fields.", fields: refError, values: echo };

  const twoFactor = await applyTwoFactorPolicy(v.roleId, v);
  const { error } = await supabase
    .from("users")
    .update({
      full_name: v.fullName,
      phone: v.phone,
      employee_id: v.employeeId,
      is_approver: v.isApprover,
      // Sending an unchanged value is harmless; the trigger compares values.
      role_id: v.roleId,
      is_entity_admin: v.isEntityAdmin,
      is_active: v.isActive,
      ...twoFactor,
    })
    .eq("id", userId);

  if (error) {
    if (error.code === "23505" && duplicateField(error) === "employeeId") {
      return { ok: false, error: "Check the highlighted fields.", fields: { employeeId: "That employee ID is already used in this organisation." }, values: echo };
    }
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
  // An unticked checkbox submits nothing, so its absence means "off". The UI
  // defaults it to ticked: the common case stays "set a temporary password,
  // make them choose their own". Unticking it lets the password the admin
  // just typed stand as-is, with no forced change on next sign-in.
  const forceChange = formData.get("forceChange") === "on";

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
  // BUG-04: resetting a more senior user's password would let you sign in
  // as them. Your own password is changed from your profile, not here.
  if (target.id === actor.userId) {
    return { ok: false, error: "Change your own password from your profile, not here." };
  }
  if (!(await canManage(userId))) return { ok: false, error: OUTRANKED };

  // Flag first, through RLS and the guard trigger. If this is refused, the
  // password is never touched.
  const { error: flagError } = await supabase
    .from("users")
    .update({ must_change_password: forceChange })
    .eq("id", userId);
  if (flagError) return { ok: false, error: explain(flagError, "Could not reset the password") };

  const { error } = await createAdminClient().auth.admin.updateUserById(target.auth_user_id, {
    password: parsed.data,
  });
  if (error) return { ok: false, error: `Could not reset the password: ${error.message}` };

  return {
    ok: true,
    message: forceChange
      ? "Password reset. They will be asked to choose a new one when they next sign in."
      : "Password reset. This password is in effect now — they will not be asked to change it.",
  };
}

// ---------------------------------------------------------------- reset two-factor (§5.7)

/**
 * Clears a user's two-factor setup entirely — authenticator secret,
 * confirmation, backup codes, and the on/off flag — so they go through
 * setup again from scratch. For someone who lost their phone, or whose
 * authenticator app otherwise needs a clean slate.
 *
 * The write itself runs through `admin_reset_two_factor`, a SECURITY
 * DEFINER function (20261212110000_two_factor_sign_in_part2.sql) rather than
 * two separate RLS-protected calls: it touches both `users` and
 * `two_factor_backup_codes` for a row that is not the caller's own, and the
 * audit's clash decision on writes like that is one checked database
 * function, not ad-hoc client calls. `users` already carries the audit
 * trigger (20261115190000_activity_log_triggers.sql), so the resulting
 * change to the target's two_factor_* columns is logged the same way any
 * other admin edit to a user row is.
 */
export async function resetTwoFactorAction(userId: string): Promise<FormState> {
  const actor = await requireManager();
  if (isFormState(actor)) return actor;

  if (userId === actor.userId) {
    return { ok: false, error: "Reset your own two-factor setup from your profile, not here." };
  }
  if (!(await canManage(userId))) return { ok: false, error: OUTRANKED };

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reset_two_factor", { p_user_id: userId });
  if (error) return { ok: false, error: explain(error, "Could not reset two-factor authentication") };

  return { ok: true, message: "Two-factor authentication reset. They will set it up again the next time it's required." };
}

// ---------------------------------------------------------------- change username

const usernameChangeSchema = z.object({ username });

export async function changeUsernameAction(
  userId: string,
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const actor = await requireManager();
  if (isFormState(actor)) return actor;

  const echo = formValues(formData);
  const parsed = usernameChangeSchema.safeParse({ username: String(formData.get("username") ?? "") });
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values: echo };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("users")
    .select("id, username, is_entity_admin")
    .eq("id", userId)
    .maybeSingle();
  if (!target) return { ok: false, error: "That user no longer exists." };
  if (target.is_entity_admin && !actor.isEntityAdmin) {
    return { ok: false, error: "Only an entity admin can change an entity admin's username." };
  }
  if (target.id !== actor.userId && !(await canManage(userId))) return { ok: false, error: OUTRANKED, values: echo };

  const nextUsername = parsed.data.username;
  if (nextUsername.toLowerCase() === target.username.toLowerCase()) {
    return { ok: true, message: "That is already their username." };
  }

  const admin = createAdminClient();
  if (await usernameTaken(admin, nextUsername)) {
    return { ok: false, error: "Check the highlighted fields.", fields: { username: "That username is taken." }, values: echo };
  }

  const { error } = await supabase.from("users").update({ username: nextUsername }).eq("id", userId);
  if (error) {
    return error.code === "23505"
      ? { ok: false, error: "Check the highlighted fields.", fields: { username: "That username is taken." }, values: echo }
      : { ok: false, error: explain(error, "Could not change the username"), values: echo };
  }

  revalidatePath("/app/users", "layout");
  revalidatePath(`/app/users/${userId}`);
  return { ok: true, message: `Username changed to @${nextUsername}.` };
}

// ---------------------------------------------------------------- roles

const TWO_FACTOR_MODES = ["off", "optional", "mandatory"] as const;
const TWO_FACTOR_METHODS = ["email", "authenticator"] as const;

const roleSchema = z.object({
  name: z.string().trim().min(2, "Enter a role name.").max(60, "Keep it under 60 characters."),
  description: optionalText(300, "Keep the description under 300 characters."),
  permissionCodes: z.array(z.string()),
  // §5.7. Validated and saved even on a built-in template role — see the
  // isSystem branch below; everything else about a template role is locked.
  twoFactorMode: z.enum(TWO_FACTOR_MODES),
  twoFactorMethods: z.array(z.enum(TWO_FACTOR_METHODS)).min(1, "Choose at least one method."),
  twoFactorRememberDays: z.coerce.number().int().min(0, "0-30 days.").max(30, "30 days is the platform cap."),
  twoFactorUserCanDisable: z.boolean(),
  // Like two-factor, editable even on a built-in template role.
  mcpUse: z.boolean(),
});

const MCP_PERMISSION = "mcp.use";

function canGrantMcp(actor: CurrentUser): boolean {
  return can(actor, MCP_PERMISSION);
}

/** Adds or removes a role's "MCP" grant on its own, for built-in template roles. */
async function setMcpGrant(
  supabase: Awaited<ReturnType<typeof createClient>>,
  actor: CurrentUser,
  roleId: string,
  on: boolean,
): Promise<{ message: string; code?: string } | null> {
  if (!canGrantMcp(actor)) return null;
  const { error } = on
    ? await supabase
        .from("role_permissions")
        .upsert({ entity_id: actor.entity.id, role_id: roleId, permission_code: MCP_PERMISSION }, { onConflict: "role_id,permission_code", ignoreDuplicates: true })
    : await supabase.from("role_permissions").delete().eq("role_id", roleId).eq("permission_code", MCP_PERMISSION);
  return error;
}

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
    twoFactorMode: String(formData.get("twoFactorMode") ?? "off"),
    twoFactorMethods: formData.getAll("twoFactorMethods").map(String),
    twoFactorRememberDays: String(formData.get("twoFactorRememberDays") ?? "0"),
    twoFactorUserCanDisable: formData.get("twoFactorUserCanDisable") === "on",
    mcpUse: formData.get("mcpUse") === "on",
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values: echo };
  }
  const v = parsed.data;
  const supabase = await createClient();

  // §5.7's two-factor policy is saved whether or not the role is a locked
  // built-in template — the one part of a template role a tenant may
  // change, same shape as the existing lock on name/description/permissions
  // below. Everything else about a template role still goes through
  // copy-to-edit.
  const twoFactorPatch = {
    two_factor_mode: v.twoFactorMode,
    two_factor_methods: v.twoFactorMethods,
    two_factor_remember_days: v.twoFactorRememberDays,
    // Not meaningful once mandatory, but saved as given: the UI hides the
    // control in that case rather than the server silently rewriting it.
    two_factor_user_can_disable: v.twoFactorUserCanDisable,
  };

  let id = roleId;
  if (id) {
    const { data: existing } = await supabase.from("roles").select("is_system").eq("id", id).maybeSingle();
    if (!existing) return { ok: false, error: "That role no longer exists." };
    if (existing.is_system) {
      const { error } = await supabase.from("roles").update(twoFactorPatch).eq("id", id);
      if (error) return { ok: false, error: explain(error, "Could not save the two-factor settings"), values: echo };
      const mcpError = await setMcpGrant(supabase, actor, id, v.mcpUse);
      if (mcpError) return { ok: false, error: explain(mcpError, "Could not save the MCP setting"), values: echo };
      revalidatePath("/app/users", "layout");
      redirect("/app/users/roles");
    }
    const patch = { name: v.name, description: v.description, ...twoFactorPatch };
    const { error } = await supabase.from("roles").update(patch).eq("id", id);
    if (error) {
      return error.code === "23505"
        ? { ok: false, error: "Check the highlighted fields.", fields: { name: "Another role already has this name." }, values: echo }
        : { ok: false, error: explain(error, "Could not save the role"), values: echo };
    }
  } else {
    const { data, error } = await supabase
      .from("roles")
      .insert({ entity_id: actor.entity.id, name: v.name, description: v.description, ...twoFactorPatch })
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
  const after = new Set(v.permissionCodes.filter((c) => c !== MCP_PERMISSION));
  // Someone who cannot grant MCP leaves it as it was rather than clearing it.
  if (canGrantMcp(actor) ? v.mcpUse : before.has(MCP_PERMISSION)) after.add(MCP_PERMISSION);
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
