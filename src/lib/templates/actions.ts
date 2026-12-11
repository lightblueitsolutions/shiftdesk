"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { sendEmail } from "@/lib/email/resend";
import { emailShell } from "@/lib/email/template";
import type { FormState } from "@/lib/forms";
import { textToHtml } from "@/lib/notifications/dispatch";
import { eventDef } from "@/lib/notifications/events";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { channelDef, renderSample, templateDef, unknownPlaceholders } from "@/lib/templates/catalogue";
import { smsProviderConfigured, whatsAppApiProviderConfigured } from "@/lib/templates/providers";

const PAGE = "/app/settings/templates";
const DENIED = "You do not have permission to perform this action";

async function requireManager(): Promise<CurrentUser | null> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return can(user, "templates.manage") ? user : null;
}

/**
 * Saves one template: its wording (and subject, for email), and its on/off
 * where the channel allows one. Live the moment it is saved: the dispatcher
 * reads the tenant's row on every send. Wording equal to the default is
 * stored as null, so it keeps following the default if that improves later.
 */
export async function saveChannelTemplateAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireManager();
  if (!user) return { ok: false, error: DENIED };

  const channel = channelDef(String(formData.get("channel") ?? ""));
  const def = channel ? templateDef(channel.value, String(formData.get("key") ?? "")) : undefined;
  if (!channel || !def) return { ok: false, error: "Unknown template." };

  const body = String(formData.get("body") ?? "").trim();
  const subject = String(formData.get("subject") ?? "").trim();
  const providerTemplateId = String(formData.get("providerTemplateId") ?? "").trim();
  const enabled = channel.perTemplateSwitch ? formData.get("enabled") === "on" : true;

  const fields: Record<string, string> = {};
  if (!body) fields.body = "Write the message.";
  else if (body.length > channel.maxBody) fields.body = `Keep it under ${channel.maxBody} characters.`;
  if (channel.hasSubject) {
    if (!subject) fields.subject = "Write a subject.";
    else if (subject.length > 200) fields.subject = "Keep the subject under 200 characters.";
  }
  if (providerTemplateId.length > 120) fields.providerTemplateId = "Keep it under 120 characters.";
  const unknown = unknownPlaceholders(`${subject} ${body}`, def.placeholders);
  if (unknown.length) fields.body = `This template can't fill ${unknown.map((p) => `{{${p}}}`).join(", ")}. Pick placeholders from the list.`;
  if (Object.keys(fields).length) return { ok: false, error: "Check the highlighted fields.", fields };

  const supabase = await createClient();
  const bodyValue = body === def.body.trim() ? null : body;

  if (channel.value === "email") {
    const event = eventDef(def.key)!;
    const values = {
      email_enabled: enabled,
      email_subject: subject === def.subject ? null : subject,
      email_body: bodyValue,
    };
    // Update only the email columns of an existing rule, so its push and
    // recipient settings (Settings → Notifications) are left alone. A new
    // rule starts from the event's default recipients, never from "nobody".
    const { data: existing } = await supabase
      .from("notification_rules")
      .select("id")
      .eq("entity_id", user.entity.id)
      .eq("event_key", def.key)
      .maybeSingle();
    const { error } = existing
      ? await supabase.from("notification_rules").update(values).eq("id", existing.id).eq("entity_id", user.entity.id)
      : await supabase.from("notification_rules").insert({
          entity_id: user.entity.id,
          event_key: def.key,
          push_enabled: true,
          audiences: event.audiences,
          created_by_user_id: user.userId,
          ...values,
        });
    if (error) return { ok: false, error: `Could not save: ${error.message}` };
  } else if (def.key === "whatsapp_open_shift") {
    const { error } = bodyValue
      ? await supabase
          .from("message_templates")
          .upsert({ entity_id: user.entity.id, key: def.key, channel: "whatsapp", body, created_by_user_id: user.userId }, { onConflict: "entity_id,key" })
      : await supabase.from("message_templates").delete().eq("entity_id", user.entity.id).eq("key", def.key);
    if (error) return { ok: false, error: `Could not save: ${error.message}` };
  } else {
    const { error } = await supabase.from("channel_templates").upsert(
      {
        entity_id: user.entity.id,
        channel: channel.value,
        template_key: def.key,
        body: bodyValue,
        enabled,
        provider_template_id: channel.hasProviderId && providerTemplateId ? providerTemplateId : null,
        created_by_user_id: user.userId,
      },
      { onConflict: "entity_id,channel,template_key" },
    );
    if (error) return { ok: false, error: `Could not save: ${error.message}` };
  }

  revalidatePath(PAGE);
  revalidatePath("/app/settings");
  return { ok: true, message: `${def.label} saved. It is live now.` };
}

/** Switches the whole SMS or WhatsApp API channel on or off for the organisation. */
export async function setChannelMasterAction(channel: "sms" | "whatsapp_api", enabled: boolean): Promise<FormState> {
  const user = await requireManager();
  if (!user) return { ok: false, error: DENIED };
  if (channel !== "sms" && channel !== "whatsapp_api") return { ok: false, error: "Unknown channel." };
  // BUG-22: no provider is connected, so switching the channel on would only
  // let admins believe messages go out. Switching it off is always allowed.
  const connected = channel === "sms" ? smsProviderConfigured() : whatsAppApiProviderConfigured();
  if (enabled && !connected) return { ok: false, error: `${channelDef(channel)!.label} is not available yet.` };
  const supabase = await createClient();
  const { error } = await supabase
    .from("message_channel_settings")
    .upsert({ entity_id: user.entity.id, channel, enabled, created_by_user_id: user.userId }, { onConflict: "entity_id,channel" });
  if (error) return { ok: false, error: `Could not save: ${error.message}` };
  revalidatePath(PAGE);
  return { ok: true, message: `${channelDef(channel)!.label} switched ${enabled ? "on" : "off"}.` };
}

/**
 * Emails the signed-in user the template as it stands in the editor (saved
 * or not), filled with sample values, so they can see it in a real inbox.
 */
export async function sendPreviewEmailAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  if (!can(user, "templates.view") && !can(user, "templates.manage")) return { ok: false, error: DENIED };

  const def = templateDef("email", String(formData.get("key") ?? ""));
  if (!def) return { ok: false, error: "Unknown template." };
  const subject = String(formData.get("subject") ?? "").trim() || def.subject || "";
  const body = String(formData.get("body") ?? "").trim() || def.body;
  if (subject.length > 200 || body.length > 4000) return { ok: false, error: "The template is too long to preview." };

  // The login's own email: read with the service-role client pinned to this user and tenant.
  const { data: me } = await createAdminClient().from("users").select("email").eq("id", user.userId).eq("entity_id", user.entity.id).maybeSingle();
  if (!me?.email) return { ok: false, error: "Your login has no email address to send the preview to." };

  const renderedSubject = renderSample(subject, user.entity.name);
  const result = await sendEmail({
    to: me.email,
    subject: `[Preview] ${renderedSubject}`,
    html: emailShell(renderedSubject.replace(/[<>&"']/g, ""), textToHtml(renderSample(body, user.entity.name))),
  });
  if (!result.ok) {
    return { ok: false, error: result.error === "not_configured" ? "Email sending is not set up on this server." : "The email provider rejected the preview." };
  }
  return { ok: true, message: `Preview sent to ${me.email}.` };
}
