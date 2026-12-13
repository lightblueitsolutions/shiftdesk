import "server-only";

import { createClient } from "@/lib/supabase/server";
import { roleWithinActor, type Grantor } from "@/lib/users/ceiling";

export type UserListRow = {
  id: string;
  username: string;
  fullName: string;
  phone: string | null;
  employeeId: string | null;
  roleName: string | null;
  isEntityAdmin: boolean;
  isApprover: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  branchNames: string[];
};

export type UserDetail = {
  id: string;
  username: string;
  email: string;
  fullName: string;
  phone: string | null;
  employeeId: string | null;
  roleId: string | null;
  isEntityAdmin: boolean;
  isApprover: boolean;
  isActive: boolean;
  branchIds: string[];
  /** §5.7: whether this user currently signs in with a second factor. */
  twoFactorOn: boolean;
  /** §5.7: whether the user may turn two_factor_on off themselves (only live under an "optional" role). */
  twoFactorLocked: boolean;
};

/** grantable: the signed-in user holds every permission of the role (BUG-04). */
export type RoleOption = {
  id: string;
  name: string;
  grantable: boolean;
  /** §5.7: this role's two-factor mode, shown on the User Master form to decide which 2FA fields apply. */
  twoFactorMode: TwoFactorMode;
  twoFactorUserCanDisable: boolean;
};
export type BranchOption = { id: string; name: string; isActive: boolean };

export const USERS_PAGE_SIZE = 50;

/**
 * As with branches, no entity filter is written here: RLS scopes `users`,
 * `roles` and `user_branches` to the caller's entity.
 */
export async function listUsers(
  page: number,
  branchId: string | null = null,
): Promise<{ rows: UserListRow[]; more: boolean }> {
  const supabase = await createClient();
  const start = (page - 1) * USERS_PAGE_SIZE;

  let query = supabase
    .from("users")
    .select("id, username, full_name, phone, employee_id, role_id, is_entity_admin, is_approver, is_active, must_change_password")
    .order("is_active", { ascending: false })
    .order("full_name")
    // One extra row tells us whether a next page exists without a count.
    .range(start, start + USERS_PAGE_SIZE);
  if (branchId) {
    // Branch access is granted per user through user_branches; an entity
    // admin has no rows there and sees every branch, so they stay in the
    // list regardless of which branch is selected.
    const { data: atBranch } = await supabase.from("user_branches").select("user_id").eq("branch_id", branchId);
    const idsAtBranch = (atBranch ?? []).map((r) => r.user_id);
    query = idsAtBranch.length
      ? query.or(`is_entity_admin.eq.true,id.in.(${idsAtBranch.join(",")})`)
      : query.eq("is_entity_admin", true);
  }

  const { data: users, error } = await query;
  if (error) throw new Error(`Could not load users: ${error.message}`);
  const more = (users ?? []).length > USERS_PAGE_SIZE;
  const page_ = (users ?? []).slice(0, USERS_PAGE_SIZE);
  const ids = page_.map((u) => u.id);
  const roleIds = [...new Set(page_.map((u) => u.role_id).filter((id): id is string => Boolean(id)))];

  const [{ data: roles }, { data: links }, { data: branches }] = await Promise.all([
    roleIds.length ? supabase.from("roles").select("id, name").in("id", roleIds) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("user_branches").select("user_id, branch_id").in("user_id", ids) : Promise.resolve({ data: [] }),
    supabase.from("branches").select("id, short_name"),
  ]);

  const roleName = new Map((roles ?? []).map((r) => [r.id, r.name]));
  const branchName = new Map((branches ?? []).map((b) => [b.id, b.short_name]));
  const branchesOf = new Map<string, string[]>();
  for (const link of links ?? []) {
    const name = branchName.get(link.branch_id);
    if (!name) continue;
    branchesOf.set(link.user_id, [...(branchesOf.get(link.user_id) ?? []), name]);
  }

  return {
    rows: page_.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      phone: u.phone,
      employeeId: u.employee_id,
      roleName: u.role_id ? (roleName.get(u.role_id) ?? null) : null,
      isEntityAdmin: u.is_entity_admin,
      isApprover: u.is_approver,
      isActive: u.is_active,
      mustChangePassword: u.must_change_password,
      branchNames: (branchesOf.get(u.id) ?? []).sort(),
    })),
    more,
  };
}

export async function getUser(id: string): Promise<UserDetail | null> {
  const supabase = await createClient();

  const [{ data: user }, { data: links }] = await Promise.all([
    supabase
      .from("users")
      .select(
        "id, username, email, full_name, phone, employee_id, role_id, is_entity_admin, is_approver, is_active, two_factor_on, two_factor_locked",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("user_branches").select("branch_id").eq("user_id", id),
  ]);

  if (!user) return null;

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.full_name,
    phone: user.phone,
    employeeId: user.employee_id,
    roleId: user.role_id,
    isEntityAdmin: user.is_entity_admin,
    isApprover: user.is_approver,
    isActive: user.is_active,
    branchIds: (links ?? []).map((l) => l.branch_id),
    twoFactorOn: user.two_factor_on,
    twoFactorLocked: user.two_factor_locked,
  };
}

export async function listRoleOptions(actor: Grantor): Promise<RoleOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("roles")
    .select("id, name, two_factor_mode, two_factor_user_can_disable, role_permissions(permission_code)")
    .order("name");
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    grantable: roleWithinActor(actor, (r.role_permissions ?? []).map((p) => p.permission_code)),
    twoFactorMode: r.two_factor_mode as TwoFactorMode,
    twoFactorUserCanDisable: r.two_factor_user_can_disable,
  }));
}

export async function listBranchOptions(): Promise<BranchOption[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("branches")
    .select("id, full_name, is_active")
    .order("full_name");
  return (data ?? []).map((b) => ({ id: b.id, name: b.full_name, isActive: b.is_active }));
}

// ---------------------------------------------------------------- roles

export type RoleListRow = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionCount: number;
  userCount: number;
};

/** §5.7. */
export type TwoFactorMode = "off" | "optional" | "mandatory";
/** §5.7. Kept open-ended (not a literal union) because the database CHECK on
 * roles.two_factor_mode is the only place "off"/"optional"/"mandatory" is
 * enforced — allowed values for two_factor_methods are checked in
 * application code only (see the migration), so a server row with a method
 * this build doesn't know about should not crash the page, just be ignored
 * by the UI. */
export type TwoFactorMethod = "email" | "authenticator";

export type RoleDetail = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissionCodes: string[];
  twoFactorMode: TwoFactorMode;
  twoFactorMethods: TwoFactorMethod[];
  twoFactorRememberDays: number;
  twoFactorUserCanDisable: boolean;
  /** LBIT v6.1 §22.5: users of this role may connect an AI assistant. */
  aiAssistant: boolean;
};

export type PermissionGroup = {
  module: string;
  permissions: { code: string; label: string }[];
};

export async function listRoles(): Promise<RoleListRow[]> {
  const supabase = await createClient();

  const [{ data: roles, error }, { data: grants }, { data: users }] = await Promise.all([
    supabase.from("roles").select("id, name, description, is_system").order("name"),
    supabase.from("role_permissions").select("role_id"),
    supabase.from("users").select("role_id").eq("is_active", true),
  ]);

  if (error) throw new Error(`Could not load roles: ${error.message}`);

  const count = (rows: { role_id: string | null }[] | null, id: string) =>
    (rows ?? []).filter((r) => r.role_id === id).length;

  return (roles ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.is_system,
    permissionCount: count(grants, r.id),
    userCount: count(users, r.id),
  }));
}

export async function getRole(id: string): Promise<RoleDetail | null> {
  const supabase = await createClient();

  const [{ data: role }, { data: grants }] = await Promise.all([
    supabase
      .from("roles")
      .select(
        "id, name, description, is_system, two_factor_mode, two_factor_methods, two_factor_remember_days, two_factor_user_can_disable, ai_assistant",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("role_permissions").select("permission_code").eq("role_id", id),
  ]);

  if (!role) return null;

  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.is_system,
    permissionCodes: (grants ?? []).map((g) => g.permission_code),
    twoFactorMode: role.two_factor_mode as TwoFactorMode,
    twoFactorMethods: (role.two_factor_methods ?? []) as TwoFactorMethod[],
    twoFactorRememberDays: role.two_factor_remember_days,
    twoFactorUserCanDisable: role.two_factor_user_can_disable,
    aiAssistant: role.ai_assistant,
  };
}

/** The permission catalogue, grouped by module in a stable order. */
export async function listPermissionGroups(): Promise<PermissionGroup[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("permissions")
    .select("code, module, label")
    .order("module")
    .order("code");

  const groups = new Map<string, PermissionGroup>();
  for (const p of data ?? []) {
    const group = groups.get(p.module) ?? { module: p.module, permissions: [] };
    group.permissions.push({ code: p.code, label: p.label });
    groups.set(p.module, group);
  }
  return [...groups.values()];
}
