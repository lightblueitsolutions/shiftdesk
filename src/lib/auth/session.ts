import "server-only";

import { connection } from "next/server";
import { cache } from "react";

import { currentBearerToken } from "@/lib/supabase/bearer";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  userId: string;
  username: string;
  fullName: string;
  /** Optional employee code. Shown in the top bar in place of initials when set. */
  employeeId: string | null;
  isEntityAdmin: boolean;
  /** Spec §4: may approve leave, swaps, offers and regularisations, whatever the role. */
  isApprover: boolean;
  /** The doctor record this login belongs to, when the user is a doctor. */
  doctorId: string | null;
  mustChangePassword: boolean;
  /**
   * LBIT v6.1 §22: whether the account menu shows "AI Assistant" — the user's role has the
   * AI assistant (MCP) tick in Role Master (the Entity Super Admin always has it).
   */
  aiAssistant: boolean;
  /** Permission codes the user's role holds. Empty for an entity admin, who bypasses them. */
  permissions: ReadonlySet<string>;
  /** §5.7, resolved from the role this user holds right now. A null role_id (e.g. some entity admins) behaves as "off" — the column default. */
  twoFactor: {
    mode: "off" | "optional" | "mandatory";
    methods: string[];
    rememberDays: number;
    userCanDisable: boolean;
    /** This user's own two_factor_on; only meaningful when mode is "optional". */
    on: boolean;
    /** Whether the user may turn their own two_factor_on off (role-level userCanDisable AND not individually locked). */
    selfCanDisable: boolean;
    /** Whether authenticator-app setup was ever completed — whatever two_factor_on holds now. */
    totpConfirmed: boolean;
  };
  entity: {
    id: string;
    name: string;
    orgId: number;
    /** IANA zone, e.g. "Asia/Kolkata". Every calendar date is read in it. */
    timezone: string;
    /** ISO 4217 code every money amount is formatted in (Settings > Organisation). */
    currencyCode: string;
    /** Suspended or cancelled means read-only apart from attendance (BUG-20). */
    subscriptionStatus: "active" | "grace" | "suspended" | "cancelled";
    /** Last day of the grace period, when the subscription is in grace. */
    graceUntil: string | null;
  };
};

/**
 * The signed-in user's ShiftDesk profile, or null.
 *
 * Every field here comes back through Row Level Security, so this returns
 * what the caller is actually allowed to see rather than what an admin would.
 * A session whose auth user has no `public.users` row — an orphan, or an
 * account whose row was deactivated — is treated as signed out.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // The Supabase client reads the clock to decide whether the access token has
  // expired, and under Cache Components an unguarded `Date.now()` fails the
  // render. This marks every caller as request-time work, which it is: the
  // answer depends on a cookie and can never be prerendered.
  await connection();

  const supabase = await createClient();

  // Verified locally against the project's asymmetric signing key, so no
  // auth-server round trip. Every query below still runs under RLS with the
  // same token, so a forged or expired one gets nothing back.
  // An AI-connector request carries its token in a header, not a cookie, so
  // there is no stored session to read it from.
  const { data: auth } = await supabase.auth.getClaims(currentBearerToken() ?? undefined);
  const authUserId = auth?.claims.sub;
  if (!authUserId) return null;

  const { data } = await supabase
    .from("users")
    .select(
      "id, username, full_name, employee_id, is_entity_admin, is_approver, must_change_password, entity_id, role_id, two_factor_on, two_factor_locked, two_factor_totp_confirmed_at, entities(legal_name, trade_name, org_id, timezone, currency_code, subscription_status, grace_until), roles(two_factor_mode, two_factor_methods, two_factor_remember_days, two_factor_user_can_disable, ai_assistant)",
    )
    .eq("auth_user_id", authUserId)
    .eq("is_active", true)
    .maybeSingle();

  if (!data || !data.entities) return null;

  // An entity admin bypasses per-permission checks, so there is nothing to
  // fetch for them. Both lookups only need the users row, so they run together.
  const [granted, { data: doctor }] = await Promise.all([
    !data.is_entity_admin && data.role_id
      ? supabase
          .from("role_permissions")
          .select("permission_code")
          .eq("entity_id", data.entity_id)
          .eq("role_id", data.role_id)
          .then((r) => r.data ?? [])
      : Promise.resolve([] as { permission_code: string }[]),
    supabase.from("doctors").select("id").eq("user_id", data.id).eq("is_active", true).maybeSingle(),
  ]);
  const permissions: ReadonlySet<string> = new Set(granted.map((row) => row.permission_code));

  // A null role_id (some entity admins) behaves exactly like the "off"
  // column default — never treat a missing role as a reason to require a
  // second factor.
  const mode = (data.roles?.two_factor_mode ?? "off") as "off" | "optional" | "mandatory";
  const userCanDisable = data.roles?.two_factor_user_can_disable ?? false;

  return {
    userId: data.id,
    isApprover: data.is_approver,
    doctorId: doctor?.id ?? null,
    username: data.username,
    fullName: data.full_name,
    employeeId: data.employee_id,
    isEntityAdmin: data.is_entity_admin,
    mustChangePassword: data.must_change_password,
    // §22.5: the role's AI assistant (MCP) tick (the Super Admin always has it). There is no
    // organisation-wide switch; the user's own switch is on their AI Assistant page.
    aiAssistant: data.is_entity_admin || (data.roles?.ai_assistant ?? false),
    permissions,
    twoFactor: {
      mode,
      methods: data.roles?.two_factor_methods ?? ["email", "authenticator"],
      rememberDays: data.roles?.two_factor_remember_days ?? 0,
      userCanDisable,
      on: data.two_factor_on,
      selfCanDisable: mode === "optional" && userCanDisable && !data.two_factor_locked,
      totpConfirmed: data.two_factor_totp_confirmed_at !== null,
    },
    entity: {
      id: data.entity_id,
      name: data.entities.trade_name ?? data.entities.legal_name,
      orgId: data.entities.org_id,
      timezone: data.entities.timezone || "Asia/Kolkata",
      currencyCode: data.entities.currency_code || "INR",
      subscriptionStatus: data.entities.subscription_status,
      graceUntil: data.entities.grace_until,
    },
  };
});

/** §5.7: whether this user must clear a second factor to use the app at all. */
export function requiresSecondFactor(user: CurrentUser): boolean {
  return user.twoFactor.mode === "mandatory" || (user.twoFactor.mode === "optional" && user.twoFactor.on);
}

/** Whether the user may see something gated by `code`. */
export function can(user: CurrentUser, code: string): boolean {
  return user.isEntityAdmin || user.permissions.has(code);
}

/**
 * Menu entries that belong to a doctor's own login as much as to staff. They
 * are not permissions in the catalogue: each one resolves to "is a doctor, or
 * holds the staff permission that covers the same screen".
 */
export function canSelf(user: CurrentUser, code: string): boolean {
  switch (code) {
    case "self.schedule":
      return user.doctorId !== null || can(user, "schedule.self");
    case "self.clock":
      return user.doctorId !== null || can(user, "timesheets.manage");
    case "self.leave":
      return user.doctorId !== null || user.isApprover || can(user, "leave.view") || can(user, "leave.approve");
    case "self.leave.apply":
      return user.doctorId !== null || can(user, "leave.approve");
    case "self.pay":
      return user.doctorId !== null;
    case "self.feedback":
      return user.doctorId !== null;
    case "self.regularise":
      return user.doctorId !== null || user.isApprover || can(user, "timesheets.view");
    // A doctor's own login has no admin dashboard, but it does have a
    // dashboard — its own panels on the same page (PR: My Dashboard).
    case "dashboard.view":
      return user.doctorId !== null || can(user, "dashboard.view");
    default:
      return can(user, code);
  }
}
