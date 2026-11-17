"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";

const CURRENT = process.env.NEXT_PUBLIC_BUILD_VERSION ?? "dev";
const POLL_MS = 60_000;

/**
 * A small floating button that appears once a newer deployment is live while
 * this tab is still on the old one. Clicking it reloads onto the new build.
 * Checks every minute and whenever the tab comes back into view.
 */
export function UpdateButton() {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (CURRENT === "dev") return;
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const { version } = (await res.json()) as { version?: string };
        if (version && version !== "dev" && version !== CURRENT) {
          setAvailable(true);
          stopped = true;
        }
      } catch {
        // Offline or mid-deploy; the next tick tries again.
      }
    };
    const id = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  if (!available) return null;

  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="fixed left-1/2 top-[76px] z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white shadow-[var(--shadow-raised)] transition-transform animate-in fade-in slide-in-from-top-2 hover:-translate-y-px hover:bg-[var(--navy-dark)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[var(--teal)]/50"
      data-print="hide"
    >
      <RefreshCw className="size-4" aria-hidden="true" />
      New update available
    </button>
  );
}
