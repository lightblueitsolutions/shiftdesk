"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { emailShell } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/resend";
import { fieldErrors, type FormState } from "@/lib/forms";
import { textToHtml } from "@/lib/notifications/dispatch";
import { eventDef, FIXED_AUDIENCES } from "@/lib/notifications/events";
import { sendPush } from "@/lib/push/send";
import { createClient } from "@/lib/supabase/server";

/** Redirects to sign-in if logged out; returns the user otherwise, permission check left to each caller. */
async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

const testSchema = z.object({
  doctorId: z.string().uuid("Choose a doctor."),
  message: z.string().trim().min(2, "Enter a message.").max(500, "Keep it under 500 characters."),
});

/** Sends a one-off, custom-typed message to one doctor right now, by push and by email, bypassing the entity's templates. */
export async function sendTestNotificationAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!can(user, "settings.organisation.manage")) return { ok: false, error: "You do not have permission to manage notifications." };
  const parsed = testSchema.safeParse({ doctorId: formData.get("doctorId"), message: formData.get("message") });
  if (!parsed.success) return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: doctor } = await supabase
    .from("doctors")
    .select("full_name, email, user_id, home_branch_id")
    .eq("id", parsed.data.doctorId)
    .eq("entity_id", user.entity.id)
    .maybeSingle();
  if (!doctor) return { ok: false, error: "Doctor not found." };
  if (!doctor.email && !doctor.user_id) return { ok: false, error: `${doctor.full_name} has no email and no app login to receive a test.` };

  const results = await Promise.allSettled([
    doctor.email
      ? sendEmail({
          to: doctor.email,
          subject: "Test notification from ShiftDesk",
          html: emailShell(`Hi ${doctor.full_name.split(" ")[0]}`, textToHtml(parsed.data.message)),
        })
      : Promise.resolve(),
    doctor.user_id
      ? sendPush(user.entity.id, doctor.user_id, { title: "Test notification", body: parsed.data.message }, doctor.home_branch_id)
      : Promise.resolve(),
  ]);
  const failed = results.some((r) => r.status === "rejected");
  return failed
    ? { ok: false, error: "Sent, but one channel failed. Check the server logs." }
    : { ok: true, message: `Test sent to ${doctor.full_name}${doctor.email ? " by email" : ""}${doctor.user_id ? " and push" : ""}.` };
}

const FIXED_CODES = new Set(FIXED_AUDIENCES.map((a) => a.code));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Saves one event's rule: push/email on or off, who receives it, and its
 * push wording. Email wording is edited in Settings → Message Templates and
 * is left untouched here (an upsert only writes the columns it names). A text field left equal to the built-in default (or blank) is
 * stored as null, so it keeps following the default if that wording is
 * improved later.
 */
export async function saveNotificationRuleAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!can(user, "settings.organisation.manage")) return { ok: false, error: "You do not have permission to manage notifications." };
  const def = eventDef(String(formData.get("event") ?? ""));
  if (!def) return { ok: false, error: "Unknown notification." };

  const audiences = formData
    .getAll("audience")
    .map(String)
    .filter((a) => FIXED_CODES.has(a) || (a.startsWith("role:") && UUID.test(a.slice(5))));
  const text = (name: string, fallback: string, max: number) => {
    const v = String(formData.get(name) ?? "").trim();
    return { value: v === "" || v === fallback ? null : v, tooLong: v.length > max };
  };
  const pushTitle = text("pushTitle", def.push.title, 120);
  const pushBody = text("pushBody", def.push.body, 500);
  const fields: Record<string, string> = {};
  if (pushTitle.tooLong) fields.pushTitle = "Keep the title under 120 characters.";
  if (pushBody.tooLong) fields.pushBody = "Keep the message under 500 characters.";
  if (Object.keys(fields).length) return { ok: false, error: "Check the highlighted fields.", fields };

  const supabase = await createClient();
  const { error } = await supabase.from("notification_rules").upsert(
    {
      entity_id: user.entity.id,
      event_key: def.key,
      push_enabled: formData.get("pushEnabled") === "on",
      email_enabled: formData.get("emailEnabled") === "on",
      audiences: [...new Set(audiences)],
      push_title: pushTitle.value,
      push_body: pushBody.value,
      created_by_user_id: user.userId,
    },
    { onConflict: "entity_id,event_key" },
  );
  if (error) return { ok: false, error: `Could not save: ${error.message}` };
  revalidatePath("/app/settings");
  return { ok: true, message: `${def.label} saved.` };
}

/**
 * Puts one event's push and recipients back on the built-in default: push
 * on, default recipients, default push wording. The email's on/off and
 * wording belong to Message Templates and are kept.
 */
export async function resetNotificationRuleAction(eventKey: string): Promise<void> {
  const user = await requireUser();
  const def = eventDef(eventKey);
  if (!can(user, "settings.organisation.manage") || !def) return;
  const supabase = await createClient();
  await supabase
    .from("notification_rules")
    .update({ push_enabled: true, audiences: def.audiences, push_title: null, push_body: null })
    .eq("entity_id", user.entity.id)
    .eq("event_key", eventKey);
  revalidatePath("/app/settings");
}
