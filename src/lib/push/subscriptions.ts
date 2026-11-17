import "server-only";

import { createClient } from "@/lib/supabase/server";

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

/**
 * Stores a browser's push subscription (spec §10/§15), keyed on `endpoint`
 * alone — the same endpoint resubscribing (e.g. after the service worker
 * updates) replaces the row rather than erroring on the unique constraint.
 */
export async function saveSubscription(
  entityId: string,
  userId: string,
  sub: PushSubscriptionInput,
  userAgent: string | null,
): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      entity_id: entityId,
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh_key: sub.keys.p256dh,
      auth_key: sub.keys.auth,
      user_agent: userAgent,
      is_active: true,
      last_used_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" },
  );
  if (error) throw new Error(`Could not save the push subscription: ${error.message}`);
}

export async function removeSubscription(endpoint: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (error) throw new Error(`Could not remove the push subscription: ${error.message}`);
}
