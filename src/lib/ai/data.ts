import "server-only";

import { dayStart, type ActivityFilterValues, type AiActivityRow, type AiConnectionRow } from "@/lib/ai/view";
import { createClient } from "@/lib/supabase/server";

/** Reads for the AI connector screens (LBIT v6.1 §22). The database checks every permission. */

export interface MyAiState {
  user_name: string;
  username: string;
  role_name: string | null;
  organisation: string;
  plan_ok: boolean;
  role_ok: boolean;
  user_on: boolean;
  refusal: string | null;
  connections: AiConnectionRow[];
}

type Result<T> = { data: T; error: null } | { data: null; error: string };

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<Result<T>> {
  const supabase = await createClient();
  // The AI functions are typed in database.ts; the cast keeps this one helper generic.
  const { data, error } = await (supabase.rpc as unknown as (f: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>)(fn, args);
  if (error) return { data: null, error: error.message };
  return { data: data as T, error: null };
}

const uuid = (v: string | undefined) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : null);

export function myAiState() {
  return call<MyAiState>("my_ai_state");
}

/** The Super Admin's Settings, AI Assistant screen: whether the plan includes AI. */
export function aiAssistantSettings() {
  return call<{ plan_ok: boolean }>("ai_assistant_settings");
}

export function aiConnections() {
  return call<AiConnectionRow[]>("ai_connections_list");
}

export function aiActivity(all: boolean, f: ActivityFilterValues, timeZone: string, limit = 200) {
  return call<AiActivityRow[]>("ai_activity", {
    p_all: all,
    p_user: all ? uuid(f.user) : null,
    p_role: all ? uuid(f.role) : null,
    p_ai_app: f.ai_app?.slice(0, 80) || null,
    p_from: dayStart(f.from, timeZone),
    p_to: dayStart(f.to, timeZone, 1),
    p_kind: f.kind === "viewed" || f.kind === "changed" ? f.kind : null,
    p_limit: limit,
    p_offset: 0,
  });
}

export function filtersFrom(sp: Record<string, string | string[] | undefined>): ActivityFilterValues {
  const one = (k: string) => {
    const v = sp[k];
    return ((Array.isArray(v) ? v[0] : v) ?? "").slice(0, 80) || undefined;
  };
  return { ai_app: one("ai_app"), from: one("from"), to: one("to"), kind: one("kind"), user: one("user"), role: one("role") };
}
