import "server-only";

import { createClient } from "@/lib/supabase/server";

export type PersonRow = {
  kind: "doctor" | "staff";
  id: string;
  name: string;
  /** @username for a login, the mobile for a doctor without one. */
  sub: string;
  /** Optional employee code. Null for a doctor with no login (no `users` row to hold it). */
  employeeId: string | null;
  typeLabel: string;
  roleName: string | null;
  branchNames: string[];
  isActive: boolean;
  isEntityAdmin: boolean;
  isApprover: boolean;
  awaitingFirstSignIn: boolean;
  hasLogin: boolean;
};

export type PeopleFilter = {
  type: "doctor" | "staff" | null;
  branchId: string | null;
  /** "permanent", "on_call", "admin" or a role id. */
  userType: string | null;
  /** Matched against name, username and mobile — case-insensitive, trimmed. */
  q: string | null;
};

export const PEOPLE_PAGE_SIZE = 50;
const CATEGORY = { permanent: "Permanent doctor", on_call: "On-call doctor" } as Record<string, string>;

/**
 * Doctors and staff logins in one list. A doctor who signs in appears once,
 * as a doctor. Each side is capped well above any clinic's size and the
 * merged list is paged here.
 */
export async function listPeople(
  filter: PeopleFilter,
  page: number,
  can: { doctors: boolean; users: boolean },
): Promise<{ rows: PersonRow[]; more: boolean }> {
  const supabase = await createClient();
  const wantDoctors = can.doctors && filter.type !== "staff" && !(filter.userType && !["permanent", "on_call"].includes(filter.userType));
  const wantStaff = can.users && filter.type !== "doctor" && !["permanent", "on_call"].includes(filter.userType ?? "");

  const [{ data: branches }, doctorsRes, usersRes, linksRes] = await Promise.all([
    supabase.from("branches").select("id, short_name"),
    wantDoctors || wantStaff
      ? (() => {
          let q = supabase
            .from("doctors")
            .select(`id, full_name, category_code, mobile, is_active, user_id, doctor_branches${filter.branchId && wantDoctors ? "!inner" : ""}(branch_id)`)
            .order("full_name")
            .limit(1000);
          if (filter.branchId && wantDoctors) q = q.eq("doctor_branches.branch_id", filter.branchId);
          if (filter.userType === "permanent" || filter.userType === "on_call") q = q.eq("category_code", filter.userType);
          return q;
        })()
      : Promise.resolve({ data: [] }),
    wantStaff
      ? (() => {
          let q = supabase
            .from("users")
            .select("id, username, full_name, employee_id, role_id, is_entity_admin, is_approver, is_active, must_change_password, roles(name)")
            .order("full_name")
            .limit(1000);
          if (filter.userType === "admin") q = q.eq("is_entity_admin", true);
          else if (filter.userType) q = q.eq("role_id", filter.userType);
          return q;
        })()
      : Promise.resolve({ data: [] }),
    wantStaff ? supabase.from("user_branches").select("user_id, branch_id").limit(5000) : Promise.resolve({ data: [] }),
  ]);

  const branchName = new Map((branches ?? []).map((b) => [b.id, b.short_name]));
  type Doc = { id: string; full_name: string; category_code: string; mobile: string; is_active: boolean; user_id: string | null; doctor_branches: { branch_id: string }[] | null };
  const doctors = (doctorsRes.data ?? []) as unknown as Doc[];
  const doctorLogins = new Set(doctors.map((d) => d.user_id).filter(Boolean));

  const userBranches = new Map<string, string[]>();
  for (const l of (linksRes.data ?? []) as { user_id: string; branch_id: string }[]) {
    userBranches.set(l.user_id, [...(userBranches.get(l.user_id) ?? []), l.branch_id]);
  }

  const rows: PersonRow[] = [];
  if (wantDoctors) {
    for (const d of doctors) {
      rows.push({
        kind: "doctor",
        id: d.id,
        name: d.full_name,
        sub: d.mobile,
        employeeId: null,
        typeLabel: CATEGORY[d.category_code] ?? "Doctor",
        roleName: null,
        branchNames: (d.doctor_branches ?? []).map((b) => branchName.get(b.branch_id) ?? "").filter(Boolean),
        isActive: d.is_active,
        isEntityAdmin: false,
        isApprover: false,
        awaitingFirstSignIn: false,
        hasLogin: Boolean(d.user_id),
      });
    }
  }
  if (wantStaff) {
    type U = { id: string; username: string; full_name: string; employee_id: string | null; is_entity_admin: boolean; is_approver: boolean; is_active: boolean; must_change_password: boolean; roles: { name: string } | null };
    for (const u of (usersRes.data ?? []) as unknown as U[]) {
      if (doctorLogins.has(u.id)) continue;
      const ids = userBranches.get(u.id) ?? [];
      if (filter.branchId && !u.is_entity_admin && !ids.includes(filter.branchId)) continue;
      rows.push({
        kind: "staff",
        id: u.id,
        name: u.full_name,
        sub: `@${u.username}`,
        employeeId: u.employee_id,
        typeLabel: u.is_entity_admin ? "Entity admin" : "Staff",
        roleName: u.roles?.name ?? null,
        branchNames: u.is_entity_admin ? ["All branches"] : ids.map((b) => branchName.get(b) ?? "").filter(Boolean),
        isActive: u.is_active,
        isEntityAdmin: u.is_entity_admin,
        isApprover: u.is_approver,
        awaitingFirstSignIn: u.is_active && u.must_change_password,
        hasLogin: true,
      });
    }
  }

  rows.sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name));
  const needle = filter.q?.trim().toLowerCase();
  const filtered = needle ? rows.filter((r) => r.name.toLowerCase().includes(needle) || r.sub.toLowerCase().includes(needle)) : rows;
  const start = (page - 1) * PEOPLE_PAGE_SIZE;
  return { rows: filtered.slice(start, start + PEOPLE_PAGE_SIZE), more: filtered.length > start + PEOPLE_PAGE_SIZE };
}
