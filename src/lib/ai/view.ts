/**
 * AI connector (LBIT v6.1 §22): plain-words formatting shared by the connect page, the AI
 * Assistant page in the profile and the AI Assistant rule screen. Pure, no server calls.
 */

export type AiRefusal = "inactive" | "plan" | "role_off" | "user_off" | "unknown_app" | "rate_limited";

/** §22.2: every refusal in plain words. Never names another organisation or any data. */
export const AI_REFUSALS: Record<AiRefusal, string> = {
  plan: "Your organisation's plan does not include AI assistant access. Ask your administrator.",
  role_off: "Your role doesn't include AI assistant access. Ask your administrator to tick AI assistant (MCP) for your role in Role Master.",
  user_off: "Your AI Assistant switch is Off. Switch it On on the AI Assistant page in your profile, then connect.",
  inactive: "This account is not active. Ask your administrator.",
  unknown_app: "This AI app is not registered any more. Start connecting again from the AI app.",
  rate_limited: "Too many tries in a short time. Wait 10 minutes and try again.",
};

export const refusalText = (r: string | null | undefined): string | null =>
  r ? (AI_REFUSALS[r as AiRefusal] ?? AI_REFUSALS.inactive) : null;

/** The MCP endpoint: the one link a user pastes into their AI app (§22.1). */
export const CONNECT_PATH = "/connect-ai";

export interface ActivityFilterValues {
  ai_app?: string;
  from?: string;
  to?: string;
  kind?: string;
  user?: string;
  role?: string;
}

export interface AiConnectionRow {
  id: string;
  ai_app: string;
  connected_at: string;
  last_used_at: string | null;
  actions_7d?: number;
  user_id?: string;
  user_name?: string | null;
  role_name?: string | null;
}

export interface AiActivityRow {
  id: number;
  at: string;
  user_id: string | null;
  user_name: string | null;
  role_name: string | null;
  by_name?: string | null;
  ai_app: string | null;
  kind: "tool_called" | "connected" | "disconnected" | "refused" | string;
  tool: string | null;
  action: string | null;
  changed: boolean;
  result: "done" | "refused" | string;
  reason: string | null;
  record_type: string | null;
  record_id: string | null;
  link: string | null;
}

const ENDED: Record<string, string> = {
  own: "Disconnected",
  own_all: "Disconnected (Disconnect all)",
  own_switch: "Disconnected (own AI Assistant switch turned Off)",
  admin: "Disconnected by an administrator",
  admin_all: "Disconnected by an administrator (Disconnect all)",
  // History only: the organisation-wide switch was removed on 13 Dec 2026.
  tenant_off: "Disconnected: AI assistant access switched off for the organisation",
  role_off: "Disconnected: AI assistant (MCP) turned off for the role",
  user_off: "Disconnected: account switched off",
  two_factor_reset: "Disconnected: two-factor sign-in was reset",
};

/** The action of one AI Activity row in plain words. */
export function activityText(r: Pick<AiActivityRow, "kind" | "reason" | "action" | "tool">): string {
  if (r.kind === "connected") return "Connected";
  if (r.kind === "disconnected") return ENDED[r.reason ?? ""] ?? "Disconnected";
  if (r.kind === "refused") {
    // History only: refusals recorded while the organisation-wide switch existed.
    if (r.reason === "tenant_off") return "Refused: AI assistant access was switched off for the organisation";
    return `Refused: ${refusalText(r.reason) ?? "not allowed"}`;
  }
  return r.action ?? r.tool ?? "Used a tool";
}

export function formatWhen(iso: string | null | undefined, timeZone: string): string {
  if (!iso) return "Not yet";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** "No AI connected" or "Connected: Claude, ChatGPT". */
export function statusLine(rows: readonly Pick<AiConnectionRow, "ai_app">[]): string {
  const names = [...new Set(rows.map((r) => r.ai_app))];
  return names.length ? `Connected: ${names.join(", ")}` : "No AI connected";
}

/** The "via AI assistant (Claude)" mark on an Audit Trail row. */
export const viaAiLabel = (name: string | null | undefined): string | null => (name ? `via AI assistant (${name})` : null);

/**
 * The instant a calendar day (YYYY-MM-DD) starts in `timeZone`, as an ISO string, so AI
 * Activity date filters follow the organisation's clock rather than UTC. Null for anything
 * that is not a date.
 */
export function dayStart(day: string | undefined, timeZone: string, addDays = 0): string | null {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split("-").map(Number);
  const utc = Date.UTC(y, m - 1, d + addDays);
  if (Number.isNaN(utc)) return null;
  // The zone's offset at that moment: format the UTC instant in the zone and compare.
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(new Date(utc))
      .map((p) => [p.type, p.value]),
  );
  const asZone = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return new Date(utc - (asZone - utc)).toISOString();
}
