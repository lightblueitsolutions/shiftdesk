"use server";

import { revalidatePath } from "next/cache";

import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

/**
 * The AI connector switches and disconnects (LBIT v6.1 §22). Each one is a database function
 * that checks the caller's permission, refuses when called through an AI app, and writes the
 * audit and AI Activity rows itself.
 */

async function run(fn: string, args: Record<string, unknown>, done: string): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await (supabase.rpc as unknown as (f: string, a: Record<string, unknown>) => Promise<{ error: { message: string } | null }>)(fn, args);
  if (error) return { ok: false, error: error.message || "That didn't save. Try again." };
  revalidatePath("/app/profile/ai-assistant");
  revalidatePath("/app/settings/ai-assistant");
  revalidatePath("/app/users/roles", "layout");
  return { ok: true, message: done };
}

const on = (formData: FormData) => formData.get("on") === "on";
const id = (formData: FormData) => {
  const v = String(formData.get("id") ?? "");
  return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
};

/** Settings, AI Assistant: the organisation switch. */
export async function setAiAssistantAccessAction(_prev: FormState | null, formData: FormData): Promise<FormState> {
  const value = on(formData);
  return run("set_ai_assistant_access", { p_on: value }, value ? "AI assistant access is On." : "AI assistant access is Off. Every connection has ended.");
}

/** Role Master: may users of this role connect an AI assistant (§22.5). Saved on its own. */
export async function setRoleAiAssistantAction(_prev: FormState | null, formData: FormData): Promise<FormState> {
  const value = on(formData);
  const role = String(formData.get("role_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(role)) return { ok: false, error: "That role no longer exists." };
  return run("set_role_ai_assistant", { p_role_id: role, p_on: value }, value ? "Users on this role may connect an AI assistant." : "AI assistant is off for this role. Everyone on it has been disconnected.");
}

/** The profile's AI Assistant page: the user's own My AI access. */
export async function setMyAiAccessAction(_prev: FormState | null, formData: FormData): Promise<FormState> {
  const value = on(formData);
  return run("set_my_ai_access", { p_on: value }, value ? "My AI access is On." : "My AI access is Off. Every AI app has been disconnected.");
}

/** One connection: the user's own, or anyone's for an administrator. */
export async function disconnectAiAction(_prev: FormState | null, formData: FormData): Promise<FormState> {
  const connection = id(formData);
  if (!connection) return { ok: false, error: "That connection has already ended." };
  return run("ai_disconnect", { p_id: connection, p_scope: null }, "Disconnected.");
}

/** Disconnect all: the user's own ("mine"), or everyone's in the organisation ("all"). */
export async function disconnectAllAiAction(_prev: FormState | null, formData: FormData): Promise<FormState> {
  const scope = formData.get("scope") === "all" ? "all" : "mine";
  return run("ai_disconnect", { p_id: null, p_scope: scope }, "Every AI app has been disconnected.");
}
