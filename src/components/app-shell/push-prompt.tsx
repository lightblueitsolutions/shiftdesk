"use client";

import { Bell, X } from "lucide-react";
import { useEffect, useState } from "react";

import { subscribePushAction } from "@/lib/push/actions";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const DISMISSED_KEY = "sd_push_dismissed";

/** A VAPID public key arrives base64url-encoded; PushManager wants raw bytes. */
function toApplicationServerKey(base64url: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0))).buffer;
}

/**
 * Registers the service worker once per visit, then — on first login only,
 * and only while the browser's own permission is still "default" — offers
 * to turn push notifications on. Dismissing it is remembered in this
 * browser so it doesn't nag every page load; it never reappears once the
 * browser's own permission has actually been granted or denied.
 */
export function PushPrompt() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // No push without a worker, but the app itself still works.
    });

    if (!PUBLIC_KEY || !("Notification" in window) || !("PushManager" in window)) return;
    if (Notification.permission !== "default") return;
    try {
      if (localStorage.getItem(DISMISSED_KEY)) return;
    } catch {
      // Private browsing or blocked storage: just show the prompt.
    }
    // Deferred a tick so the prompt appears after mount rather than as part
    // of this effect's own synchronous body (React's own guidance against
    // cascading renders from a same-tick setState in an effect).
    const id = setTimeout(() => setVisible(true), 0);
    return () => clearTimeout(id);
  }, []);

  function dismiss() {
    setVisible(false);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Nothing to persist if storage is blocked; it just asks again next visit.
    }
  }

  async function enable() {
    if (!PUBLIC_KEY) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        dismiss();
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: toApplicationServerKey(PUBLIC_KEY),
      });
      const json = sub.toJSON();
      if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
        await subscribePushAction({ endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } }, navigator.userAgent);
      }
      dismiss();
    } catch {
      dismiss();
    } finally {
      setBusy(false);
    }
  }

  if (!visible) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-sm items-start gap-3 rounded-lg border bg-card p-4 text-card-foreground shadow-[var(--shadow-raised)] animate-in fade-in slide-in-from-bottom-2 sm:left-auto sm:right-4"
      data-print="hide"
    >
      <Bell className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
      <div className="flex-1 text-sm">
        <p className="font-medium">Turn on notifications?</p>
        <p className="text-muted-foreground">Get notified about shift changes, leave decisions and swap requests.</p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={enable}
            disabled={busy}
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:brightness-105 disabled:opacity-60"
          >
            {busy ? "Turning on…" : "Turn on"}
          </button>
          <button type="button" onClick={dismiss} className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted">
            Not now
          </button>
        </div>
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
        <X className="size-4" />
      </button>
    </div>
  );
}
