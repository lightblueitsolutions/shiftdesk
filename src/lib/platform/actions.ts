"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { fieldErrors, formValues, type FormState } from "@/lib/forms";
import { requirePlatformAdmin } from "@/lib/platform/session";
import { timeZones } from "@/lib/settings/zones";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { synthesiseLoginEmail, temporaryPassword, username, usernameTaken } from "@/lib/users/rules";

const ZONES = new Set(timeZones());

const tenantSchema = z.object({
  legalName: z.string().trim().min(2, "Enter the legal name.").max(200, "Keep it under 200 characters."),
  tradeName: z
    .string()
    .trim()
    .max(200, "Keep it under 200 characters.")
    .optional()
    .transform((v) => v || null),
  superAdminEmail: z.string().trim().email("Enter an email address."),
  timezone: z.string().refine((v) => ZONES.has(v), "Choose a time zone."),
  subscriptionTier: z.enum(["desk", "ward", "campus", "enterprise"]),
  branchFullName: z.string().trim().min(2, "Enter the branch's full name.").max(120, "Keep it under 120 characters."),
  branchShortName: z.string().trim().min(1, "Enter a short name.").max(30, "Keep it under 30 characters."),
  adminFullName: z.string().trim().min(2, "Enter the administrator's full name.").max(120, "Keep it under 120 characters."),
  adminUsername: username,
  adminPassword: temporaryPassword,
});

function readForm(formData: FormData) {
  return {
    legalName: String(formData.get("legalName") ?? ""),
    tradeName: String(formData.get("tradeName") ?? ""),
    superAdminEmail: String(formData.get("superAdminEmail") ?? ""),
    timezone: String(formData.get("timezone") ?? ""),
    subscriptionTier: String(formData.get("subscriptionTier") ?? ""),
    branchFullName: String(formData.get("branchFullName") ?? ""),
    branchShortName: String(formData.get("branchShortName") ?? ""),
    adminFullName: String(formData.get("adminFullName") ?? ""),
    adminUsername: String(formData.get("adminUsername") ?? ""),
    adminPassword: String(formData.get("adminPassword") ?? ""),
  };
}

/**
 * Provisions a new tenant end to end — Entity, first Branch, and its
 * super-admin login — replacing what was previously hand-run SQL (spec §15:
 * "each clinic Entity is provisioned manually by the ShiftDesk platform
 * admin"). Runs as the signed-in platform admin, not the service role: RLS
 * already grants platform admins full access to `entities`, `branches` and
 * `users` (see `entities_insert`/`branches_write`/`users_write` in
 * 20261115081054_rls_tenancy.sql), so the admin client is used only for the
 * one step a session genuinely cannot do — creating the Supabase Auth
 * account — exactly like `lib/users/actions.ts` does for an existing tenant.
 *
 * `shiftdesk_company_id` is a known-redundant column (see project notes);
 * it is still `not null unique` until someone approves dropping it, so a
 * placeholder is generated here rather than asked of whoever is onboarding
 * the tenant.
 */
export async function createTenantAction(_previous: FormState | null, formData: FormData): Promise<FormState> {
  await requirePlatformAdmin();

  const echo = formValues(formData);
  delete echo.adminPassword;

  const parsed = tenantSchema.safeParse(readForm(formData));
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error), values: echo };
  }
  const v = parsed.data;

  const admin = createAdminClient();
  if (await usernameTaken(admin, v.adminUsername)) {
    return { ok: false, error: "Check the highlighted fields.", fields: { adminUsername: "That username is taken." }, values: echo };
  }

  const supabase = await createClient();

  const { data: entity, error: entityError } = await supabase
    .from("entities")
    .insert({
      legal_name: v.legalName,
      trade_name: v.tradeName,
      shiftdesk_company_id: `SD-${crypto.randomUUID().split("-")[0].toUpperCase()}`,
      super_admin_email: v.superAdminEmail,
      timezone: v.timezone,
      subscription_tier: v.subscriptionTier,
      subscription_status: "active",
      subscription_started_on: new Date().toISOString().slice(0, 10),
    })
    .select("id, org_id")
    .single();
  if (entityError || !entity) {
    return { ok: false, error: `Could not create the tenant: ${entityError?.message ?? "unknown error"}`, values: echo };
  }

  const { data: branch, error: branchError } = await supabase
    .from("branches")
    .insert({ entity_id: entity.id, full_name: v.branchFullName, short_name: v.branchShortName })
    .select("id")
    .single();
  if (branchError || !branch) {
    await supabase.from("entities").delete().eq("id", entity.id);
    return { ok: false, error: `Could not create the first branch: ${branchError?.message ?? "unknown error"}`, values: echo };
  }

  const loginEmail = synthesiseLoginEmail(v.adminUsername, entity.org_id);
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    email: loginEmail,
    password: v.adminPassword,
    email_confirm: true,
  });
  if (authError || !created.user) {
    await supabase.from("entities").delete().eq("id", entity.id);
    const taken = authError?.message?.toLowerCase().includes("already");
    return taken
      ? { ok: false, error: "Check the highlighted fields.", fields: { adminUsername: "That username is taken." }, values: echo }
      : { ok: false, error: `Could not create the sign-in account: ${authError?.message ?? "unknown error"}`, values: echo };
  }

  const { data: userRow, error: userError } = await supabase
    .from("users")
    .insert({
      entity_id: entity.id,
      auth_user_id: created.user.id,
      username: v.adminUsername,
      email: loginEmail,
      full_name: v.adminFullName,
      is_entity_admin: true,
      is_approver: false,
      must_change_password: true,
    })
    .select("id")
    .single();
  if (userError || !userRow) {
    await admin.auth.admin.deleteUser(created.user.id);
    await supabase.from("entities").delete().eq("id", entity.id);
    return { ok: false, error: `Could not create the administrator login: ${userError?.message ?? "unknown error"}`, values: echo };
  }

  await supabase.from("user_branches").insert({ entity_id: entity.id, user_id: userRow.id, branch_id: branch.id });

  redirect(`/platform?created=${entity.org_id}`);
}
