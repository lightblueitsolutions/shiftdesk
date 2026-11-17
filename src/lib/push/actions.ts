"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { removeSubscription, saveSubscription, type PushSubscriptionInput } from "@/lib/push/subscriptions";

export async function subscribePushAction(sub: PushSubscriptionInput, userAgent: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  await saveSubscription(user.entity.id, user.userId, sub, userAgent || null);
  return { ok: true };
}

export async function unsubscribePushAction(endpoint: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  await removeSubscription(endpoint);
  return { ok: true };
}
