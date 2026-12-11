import "server-only";

import { randomBytes } from "node:crypto";

import { z } from "zod";

import type { createAdminClient } from "@/lib/supabase/admin";

/**
 * Usernames become part of a sign-in identity used across every organisation
 * on the platform, so the character set is kept to what survives being typed
 * on a phone keyboard and embedded in a synthetic email address.
 */
export const username = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters.")
  .max(32, "Keep it under 32 characters.")
  .regex(/^[A-Za-z0-9._-]+$/, "Use only letters, numbers, dots, dashes and underscores.");

/**
 * Optional, free-text employee code. Trimmed; blank becomes null. Uniqueness
 * within an Entity is enforced by the database (`users_entity_id_employee_id_idx`),
 * not here — RLS scopes every caller's view to their own Entity, so there is
 * nothing to check across tenants.
 */
export const employeeId = z
  .string()
  .trim()
  .max(40, "Keep it under 40 characters.")
  .optional()
  .transform((v) => v || null);

/** Blueprint §6: at least 8 characters, with a letter and a number. */
export const temporaryPassword = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Keep it under 72 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

/**
 * Usernames are unique across the whole platform, and RLS hides other
 * organisations' users, so availability can only be checked with the service
 * role. Only a yes/no comes back; no other tenant's data does.
 */
export async function usernameTaken(admin: ReturnType<typeof createAdminClient>, name: string): Promise<boolean> {
  const { count } = await admin
    .from("users")
    .select("id", { count: "exact", head: true })
    .ilike("username", name.replace(/[\\%_]/g, "\\$&"));
  return (count ?? 0) > 0;
}

/**
 * Many staff have no email of their own. Supabase Auth needs one, so a
 * synthetic address under the reserved .invalid TLD stands in: it can never be
 * delivered to, and it is never shown to anyone.
 *
 * The random part keeps it unguessable (BUG-09). Without it, anyone who knew
 * a username and the clinic's org id could aim password guesses straight at
 * Supabase Auth with the public key, skipping ShiftDesk's lockout. Sign-in
 * reads the stored address, so nothing ever needs to rebuild it.
 */
export function synthesiseLoginEmail(name: string, orgId: string | number): string {
  return `${name.toLowerCase()}.${randomBytes(6).toString("hex")}@${orgId}.users.shiftdesk.invalid`;
}
