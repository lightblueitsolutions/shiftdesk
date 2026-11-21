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

export type NotificationRuleRow = {
  pushEnabled: boolean;
  emailEnabled: boolean;
  audiences: string[];
  pushTitle: string | null;
  pushBody: string | null;
  emailSubject: string | null;
  emailBody: string | null;
};

/** The entity's saved per-event rules, by event key; an event with no row runs on its built-in default. */
export async function listNotificationRules(entityId: string): Promise<Record<string, NotificationRuleRow>> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notification_rules")
    .select("event_key, push_enabled, email_enabled, audiences, push_title, push_body, email_subject, email_body")
    .eq("entity_id", entityId);
  return Object.fromEntries(
    (data ?? []).map((r) => [
      r.event_key,
      {
        pushEnabled: r.push_enabled,
        emailEnabled: r.email_enabled,
        audiences: r.audiences,
        pushTitle: r.push_title,
        pushBody: r.push_body,
        emailSubject: r.email_subject,
        emailBody: r.email_body,
      },
    ]),
  );
}

/** The entity's roles, for the "send to people with this role" ticks. */
export async function listRoleChoices(entityId: string): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("roles").select("id, name").eq("entity_id", entityId).order("name");
  return (data ?? []).map((r) => ({ id: r.id, name: r.name }));
}
