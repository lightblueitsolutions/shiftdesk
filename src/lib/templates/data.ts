import "server-only";

import { createClient } from "@/lib/supabase/server";
import { type Channel, templatesFor, type TemplateDef } from "@/lib/templates/catalogue";
import { smsProviderConfigured, whatsAppApiProviderConfigured } from "@/lib/templates/providers";

export type TemplateRow = {
  def: TemplateDef;
  /** The text in force: the tenant's edit, or the default. */
  subject: string | null;
  body: string;
  enabled: boolean;
  providerTemplateId: string | null;
  /** True when the tenant has changed the wording from the default. */
  customised: boolean;
};

export type ChannelState = {
  /** Master switch; null for channels that have none. */
  masterEnabled: boolean | null;
  /** Whether a delivery provider is connected; null for channels that need none. */
  providerConnected: boolean | null;
};

/**
 * Every template on one channel, with the tenant's edits applied. The set is
 * the fixed built-in catalogue (about twenty per channel), so one bounded
 * query per channel, columns named, no pagination needed.
 */
export async function listChannelTemplates(entityId: string, channel: Channel): Promise<{ rows: TemplateRow[]; state: ChannelState }> {
  const supabase = await createClient();
  const defs = templatesFor(channel);

  if (channel === "email") {
    const { data } = await supabase
      .from("notification_rules")
      .select("event_key, email_enabled, email_subject, email_body")
      .eq("entity_id", entityId);
    const byKey = new Map((data ?? []).map((r) => [r.event_key, r]));
    return {
      rows: defs.map((def) => {
        const r = byKey.get(def.key);
        return {
          def,
          subject: r?.email_subject ?? def.subject,
          body: r?.email_body ?? def.body,
          enabled: r?.email_enabled ?? true,
          providerTemplateId: null,
          customised: Boolean(r?.email_subject || r?.email_body),
        };
      }),
      state: { masterEnabled: null, providerConnected: null },
    };
  }

  const [{ data }, openShift, master] = await Promise.all([
    supabase.from("channel_templates").select("template_key, body, enabled, provider_template_id").eq("entity_id", entityId).eq("channel", channel),
    channel === "whatsapp"
      ? supabase.from("message_templates").select("key, body").eq("entity_id", entityId).eq("key", "whatsapp_open_shift").maybeSingle()
      : Promise.resolve({ data: null }),
    channel === "whatsapp"
      ? Promise.resolve({ data: null })
      : supabase.from("message_channel_settings").select("enabled").eq("entity_id", entityId).eq("channel", channel).maybeSingle(),
  ]);
  const byKey = new Map((data ?? []).map((r) => [r.template_key, r]));

  return {
    rows: defs.map((def) => {
      if (def.key === "whatsapp_open_shift") {
        const body = openShift.data?.body ?? def.body;
        return { def, subject: null, body, enabled: true, providerTemplateId: null, customised: Boolean(openShift.data) };
      }
      const r = byKey.get(def.key);
      return {
        def,
        subject: null,
        body: r?.body ?? def.body,
        enabled: channel === "whatsapp" ? true : (r?.enabled ?? true),
        providerTemplateId: r?.provider_template_id ?? null,
        customised: Boolean(r?.body),
      };
    }),
    state:
      channel === "whatsapp"
        ? { masterEnabled: null, providerConnected: null }
        : {
            masterEnabled: master.data?.enabled ?? false,
            providerConnected: channel === "sms" ? smsProviderConfigured() : whatsAppApiProviderConfigured(),
          },
  };
}

export type ChannelSummary = Record<"sms" | "whatsapp_api", { masterEnabled: boolean; providerConnected: boolean }>;

/** Master switch and provider state of the two paid channels, for the channel tabs' status lines. One query. */
export async function getChannelSummary(entityId: string): Promise<ChannelSummary> {
  const supabase = await createClient();
  const { data } = await supabase.from("message_channel_settings").select("channel, enabled").eq("entity_id", entityId);
  const on = (c: string) => data?.find((r) => r.channel === c)?.enabled ?? false;
  return {
    sms: { masterEnabled: on("sms"), providerConnected: smsProviderConfigured() },
    whatsapp_api: { masterEnabled: on("whatsapp_api"), providerConnected: whatsAppApiProviderConfigured() },
  };
}
