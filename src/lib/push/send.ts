import "server-only";

import * as webpush from "web-push";

import { createAdminClient } from "@/lib/supabase/admin";

let vapidConfigured = false;

function ensureVapid(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return false;
  if (!vapidConfigured) {
    webpush.setVapidDetails("mailto:support@shiftdesk.in", publicKey, privateKey);
    vapidConfigured = true;
  }
  return true;
}

type Payload = { title: string; body: string; url?: string };

/** The branch's own admin toggle (Settings → branch), defaulting to on if the branch can't be read. */
async function branchAllowsPush(branchId: string): Promise<boolean> {
  const supabase = createAdminClient();
  const { data } = await supabase.from("branches").select("push_notifications_enabled").eq("id", branchId).maybeSingle();
  return data?.push_notifications_enabled ?? true;
}

/** The entity-wide master switch (Settings → Notifications), checked before the per-branch one. */
async function entityAllowsPush(entityId: string): Promise<boolean> {
  const supabase = createAdminClient();
  const { data } = await supabase.from("entities").select("push_notifications_master_enabled").eq("id", entityId).maybeSingle();
  return data?.push_notifications_master_enabled ?? true;
}

/**
 * Push to every active subscription a user holds (spec §10/§15 — a doctor
 * may have the app installed on a phone and a tablet). Runs with the
 * service-role client: a doctor's own session can only touch their own
 * subscription rows (RLS `push_subscriptions_own`), but schedule-publish and
 * leave-decision notifications are sent by whoever triggered the action, not
 * by the recipient themselves. No-ops silently if VAPID keys aren't set, the
 * same convention as `lib/email/resend.ts` for `RESEND_API_KEY`.
 *
 * `branchId` is the branch the notification concerns (a doctor's home
 * branch, or the shift's branch for a swap/offer) — pass it so an admin who
 * has switched push off for that branch is honoured. Omit it only when the
 * notification has no single branch to check against.
 */
export async function sendPush(entityId: string, userId: string, payload: Payload, branchId?: string | null): Promise<void> {
  if (!ensureVapid()) {
    console.warn("Push notification skipped: VAPID keys are not configured.");
    return;
  }
  if (!(await entityAllowsPush(entityId))) return;
  if (branchId && !(await branchAllowsPush(branchId))) return;

  const supabase = createAdminClient();
  const { data: subs } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh_key, auth_key")
    .eq("entity_id", entityId)
    .eq("user_id", userId)
    .eq("is_active", true);
  if (!subs || subs.length === 0) return;

  await Promise.allSettled(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh_key, auth: sub.auth_key } },
          JSON.stringify(payload),
        );
        await supabase.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", sub.id);
      } catch (err) {
        // 404/410 means the browser revoked the subscription — the user never
        // unsubscribed through the app, so it has to be cleaned up here instead.
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        }
      }
    }),
  );
}
