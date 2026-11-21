"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { can, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { emailShell } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/resend";
import { fieldErrors, type FormState } from "@/lib/forms";
import { TEMPLATE_DEFS, type TemplateKey } from "@/lib/notifications/templates";
import { sendPush } from "@/lib/push/send";
import { createClient } from "@/lib/supabase/server";

/** Redirects to sign-in if logged out; returns the user otherwise, permission check left to each caller. */
async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

const TEMPLATE_KEYS = new Set(TEMPLATE_DEFS.map((t) => t.key));

/** Saves (or clears, on an empty body) the entity's override of one template's text. */
export async function saveTemplateAction(_p: FormState | null, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!can(user, "settings.organisation.manage")) return { ok: false, error: "You do not have permission to manage notifications." };
  const key = String(formData.get("key") ?? "");
  if (!TEMPLATE_KEYS.has(key as TemplateKey)) return { ok: false, error: "Unknown template." };
  const body = String(formData.get("body") ?? "").trim();
  if (body.length < 1 || body.length > 1000) {
    return { ok: false, error: "Check the message.", fields: { body: "Keep the message between 1 and 1000 characters." } };
  }

  const supabase = await createClient();
  const def = TEMPLATE_DEFS.find((t) => t.key === key)!;
  if (body === def.default) {
    // Back to the built-in default: clear the override rather than storing a duplicate.
    await supabase.from("message_templates").delete().eq("entity_id", user.entity.id).eq("key", key);
  } else {
    const { error } = await supabase
      .from("message_templates")
      .upsert({ entity_id: user.entity.id, key, channel: def.channel, body, created_by_user_id: user.userId }, { onConflict: "entity_id,key" });
    if (error) return { ok: false, error: `Could not save: ${error.message}` };
  }

  revalidatePath("/app/settings");
  return { ok: true, message: "Template saved." };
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
          html: emailShell(`Hi ${doctor.full_name.split(" ")[0]}`, `<p>${parsed.data.message}</p>`),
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
