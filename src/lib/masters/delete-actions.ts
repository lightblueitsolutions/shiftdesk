"use server";

import { revalidatePath } from "next/cache";

import { can, getCurrentUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type DeleteResult = { ok: true } | { ok: false; error: string };

// Postgres foreign_key_violation: the row is still referenced (shifts,
// attendance, wage periods...). History must survive, so deactivation is the
// way out rather than cascading the delete.
const FK_VIOLATION = "23503";

function inUse(noun: string): DeleteResult {
  return { ok: false, error: `This ${noun} is linked to existing records, so it can't be deleted. Mark it inactive instead.` };
}

async function remove(table: "branches" | "roles" | "doctors" | "users", id: string, noun: string): Promise<DeleteResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.from(table).delete().eq("id", id).select("id");
  if (error) return error.code === FK_VIOLATION ? inUse(noun) : { ok: false, error: `Could not delete the ${noun}: ${error.message}` };
  if (!data?.length) return { ok: false, error: `That ${noun} no longer exists or you can't delete it.` };
  return { ok: true };
}

export async function deleteBranchAction(id: string): Promise<DeleteResult> {
  const user = await getCurrentUser();
  if (!user || !can(user, "branches.delete")) return { ok: false, error: "You do not have permission to delete branches." };
  const result = await remove("branches", id, "branch");
  if (result.ok) revalidatePath("/app/branches");
  return result;
}

export async function deleteRoleAction(id: string): Promise<DeleteResult> {
  const user = await getCurrentUser();
  if (!user || !can(user, "roles.delete")) return { ok: false, error: "You do not have permission to delete roles." };
  const supabase = await createClient();
  const { data: role } = await supabase.from("roles").select("is_system").eq("id", id).maybeSingle();
  if (role?.is_system) return { ok: false, error: "Built-in roles can't be deleted." };
  const result = await remove("roles", id, "role");
  if (result.ok) revalidatePath("/app/users/roles");
  return result;
}

export async function deleteDoctorAction(id: string): Promise<DeleteResult> {
  const user = await getCurrentUser();
  if (!user || !can(user, "doctors.delete")) return { ok: false, error: "You do not have permission to delete doctors." };
  const result = await remove("doctors", id, "doctor");
  if (result.ok) {
    revalidatePath("/app/doctors");
    revalidatePath("/app/users");
  }
  return result;
}

export async function deleteUserAction(id: string): Promise<DeleteResult> {
  const user = await getCurrentUser();
  if (!user || !can(user, "users.delete")) return { ok: false, error: "You do not have permission to delete users." };
  if (id === user.userId) return { ok: false, error: "You can't delete your own login." };

  const supabase = await createClient();
  const { data: target } = await supabase.from("users").select("auth_user_id, is_entity_admin").eq("id", id).maybeSingle();
  if (!target) return { ok: false, error: "That user no longer exists or you can't delete it." };
  if (target.is_entity_admin && !user.isEntityAdmin) return { ok: false, error: "Only an entity admin can delete another entity admin." };

  const result = await remove("users", id, "user");
  if (!result.ok) return result;
  // The users row is gone; drop the sign-in account too so the login can't be reused.
  if (target.auth_user_id) await createAdminClient().auth.admin.deleteUser(target.auth_user_id);
  revalidatePath("/app/users");
  return result;
}
