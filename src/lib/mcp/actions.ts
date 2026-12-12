"use server";

import { revalidatePath } from "next/cache";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Disconnects one AI app from the signed-in user's own login. Supabase marks
 * the consent revoked and invalidates that app's tokens, so it has to ask
 * again. Users can always disconnect, even when MCP has been turned off.
 */
export async function disconnectAiApp(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return;
  const clientId = String(formData.get("clientId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return;
  const supabase = await createClient();
  await supabase.auth.oauth.revokeGrant({ clientId });
  revalidatePath("/app/mcp");
}
