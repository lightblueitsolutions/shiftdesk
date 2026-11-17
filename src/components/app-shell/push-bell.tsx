"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useState } from "react";

import { subscribePushAction, unsubscribePushAction } from "@/lib/push/actions";
import { cn } from "@/lib/utils";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const safe = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(safe);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

type Status = "unsupported" | "checking" | "off" | "on" | "busy";

/**
 * Spec §10/§15's Web Push toggle — schedule-publish and leave-decision
 * alerts (lib/email/notify.ts) go out here once a device subscribes.
 * Renders nothing until the browser's own support and subscription state
 * are known, and nothing at all on a browser without Push API support
 * (desktop Safari, most in-app browsers) — there's nothing for this control
 * to do there.
 */
export function PushBell() {
  const [supported] = useState(
    () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window,
  );
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;
    navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (!cancelled) setStatus(sub ? "on" : "off");
      })
      .catch(() => {
        if (!cancelled) setStatus("unsupported");
      });
    return () => {
      cancelled = true;
    };
  }, [supported]);

  if (!supported || status === "unsupported" || status === "checking") return null;

  const toggle = async () => {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) return;

    const previous = status;
    setStatus("busy");
    try {
      const reg = await navigator.serviceWorker.ready;
      if (previous === "on") {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await unsubscribePushAction(sub.endpoint);
          await sub.unsubscribe();
        }
        setStatus("off");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus("off");
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
      const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh: string; auth: string } };
      if (json.endpoint && json.keys) {
        await subscribePushAction({ endpoint: json.endpoint, keys: json.keys }, navigator.userAgent);
      }
      setStatus("on");
    } catch {
      setStatus(previous);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={status === "busy"}
      aria-pressed={status === "on"}
      aria-label={status === "on" ? "Turn off push notifications" : "Turn on push notifications"}
      title={status === "on" ? "Push notifications on" : "Turn on push notifications"}
      className={cn(
        "hidden size-9 items-center justify-center rounded-lg outline-none transition-colors hover:bg-muted focus-visible:bg-muted lg:flex",
        status === "on" ? "text-primary" : "text-muted-foreground",
      )}
    >
      {status === "on" ? <Bell className="size-[18px]" /> : <BellOff className="size-[18px]" />}
    </button>
  );
}
