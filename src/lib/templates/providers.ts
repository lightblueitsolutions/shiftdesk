import "server-only";

/**
 * The plug points for the two automatic channels that need a paid provider.
 *
 * Neither is connected today, so both report "not_configured" and send
 * nothing. Nothing here pretends to deliver. Connecting one means: pick a
 * provider (an Indian DLT-registered SMS gateway such as MSG91, or a
 * WhatsApp Business Solution Provider such as Gupshup / Interakt / Meta
 * Cloud API), set its env vars, and fill in the matching function below.
 * The dispatcher, templates and switches already call these.
 */

export type ProviderResult = { ok: boolean; error?: "not_configured" | string };

export type OutboundMessage = {
  /** E.164-ish phone number, e.g. +919876543210. */
  to: string;
  body: string;
  /** DLT template id (SMS) or approved template name (WhatsApp API), from the template's settings. */
  providerTemplateId: string | null;
};

export function smsProviderConfigured(): boolean {
  return Boolean(process.env.SMS_PROVIDER && process.env.SMS_API_KEY);
}

export function whatsAppApiProviderConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_API_PROVIDER && process.env.WHATSAPP_API_KEY);
}

export async function sendSms(message: OutboundMessage): Promise<ProviderResult> {
  if (!smsProviderConfigured()) {
    console.warn(`[sms] No SMS provider connected — skipped a message to ${message.to}.`);
    return { ok: false, error: "not_configured" };
  }
  // A provider is named in env but its adapter hasn't been written yet.
  console.error(`[sms] SMS_PROVIDER="${process.env.SMS_PROVIDER}" has no adapter in lib/templates/providers.ts — nothing sent.`);
  return { ok: false, error: "no_adapter" };
}

export async function sendWhatsAppApi(message: OutboundMessage): Promise<ProviderResult> {
  if (!whatsAppApiProviderConfigured()) {
    console.warn(`[whatsapp-api] No WhatsApp API provider connected — skipped a message to ${message.to}.`);
    return { ok: false, error: "not_configured" };
  }
  console.error(`[whatsapp-api] WHATSAPP_API_PROVIDER="${process.env.WHATSAPP_API_PROVIDER}" has no adapter in lib/templates/providers.ts — nothing sent.`);
  return { ok: false, error: "no_adapter" };
}
