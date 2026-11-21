import "server-only";

import { defaultBody, type TemplateKey } from "@/lib/notifications/templates";
import { createClient } from "@/lib/supabase/server";

/** Every template an entity has overridden; a key with no row simply uses its built-in default. */
export async function listTemplateOverrides(entityId: string): Promise<Map<TemplateKey, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("message_templates").select("key, body").eq("entity_id", entityId);
  return new Map((data ?? []).map((r) => [r.key as TemplateKey, r.body]));
}

/** The effective body for a key: the entity's override if it set one, else the built-in default. */
export async function getTemplateBody(entityId: string, key: TemplateKey): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("message_templates").select("body").eq("entity_id", entityId).eq("key", key).maybeSingle();
  return data?.body ?? defaultBody(key);
}

/** The entity's display name and default pay-type note, for the WhatsApp open-shift message. */
export async function getEntityNotificationVars(entityId: string): Promise<{ entityName: string; payType: string }> {
  const supabase = await createClient();
  const { data } = await supabase.from("entities").select("legal_name, trade_name, default_pay_type_note").eq("id", entityId).maybeSingle();
  return { entityName: data?.trade_name || data?.legal_name || "", payType: data?.default_pay_type_note ?? "Immediately after shift ends." };
}
