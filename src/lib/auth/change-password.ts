"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/session";
import { fieldErrors, type FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { afterSignInPath } from "@/lib/auth/return-to";

const schema = z
  .object({
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .max(72, "Keep it under 72 characters.")
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "The two passwords do not match.",
  });

/**
 * Blueprint §6: an account issued by an administrator must choose its own
 * password before doing anything else.
 *
 * The password is changed through Supabase Auth as the signed-in user, then
 * `complete_password_change` clears the flag on the caller's own row and no
 * other. Neither step needs, or uses, the service role.
 */
export async function changePasswordAction(
  _previous: FormState | null,
  formData: FormData,
): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const parsed = schema.safeParse({
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!parsed.success) {
    return { ok: false, error: "Check the highlighted fields.", fields: fieldErrors(parsed.error) };
  }

  const supabase = await createClient();

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    // Supabase refuses a new password identical to the current one.
    const same = /same|different/i.test(error.message);
    return same
      ? { ok: false, error: "Check the highlighted fields.", fields: { password: "Choose a password different from the temporary one." } }
      : { ok: false, error: `Could not change the password: ${error.message}` };
  }

  const { error: flagError } = await supabase.rpc("complete_password_change");
  if (flagError) {
    return { ok: false, error: `Your password was changed, but we could not record it: ${flagError.message}` };
  }

  redirect(await afterSignInPath());
}
