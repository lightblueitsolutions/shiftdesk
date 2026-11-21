"use client";

import { useState, useTransition } from "react";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { selfClockAction } from "@/lib/timesheets/clock-actions";

/**
 * Reads the device position, then asks the server to check the geofence and
 * record the time. Check-in uses the brand teal→green gradient from the
 * marketing mock (Ibrahim asked for this look specifically); check-out stays
 * amber so it reads as a distinct, deliberate action, never a same-colored
 * toggle. `tone="light"` is for placing this on the navy dashboard card.
 */
export function SelfClock({
  shiftId,
  checkedIn,
  actualInAt,
  overdueHours,
  tone = "default",
}: {
  shiftId: string;
  checkedIn: boolean;
  /** ISO timestamp of the check-in, when checked in — used to catch a forgotten checkout. */
  actualInAt?: string | null;
  /** The org's "forgot to check out" threshold, from Settings → Organisation Profile. */
  overdueHours: number;
  tone?: "default" | "light";
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [locating, setLocating] = useState(false);
  const [pending, startTransition] = useTransition();
  const [confirmingOverdue, setConfirmingOverdue] = useState(false);
  const busy = locating || pending;

  function clock() {
    setMessage(null);
    if (!("geolocation" in navigator)) {
      setMessage({ ok: false, text: "This device cannot share its location, so self check-in is not possible on it." });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        startTransition(async () => {
          const res = await selfClockAction(shiftId, {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
          });
          setMessage({ ok: res.ok, text: res.message });
          if (res.ok) router.refresh();
        });
      },
      (err) => {
        setLocating(false);
        setMessage({
          ok: false,
          text:
            err.code === err.PERMISSION_DENIED
              ? "Location access is blocked. Allow it for this site in your browser settings; check-in needs it."
              : "Your location could not be found. Move to an open area and try again.",
        });
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  }

  function handlePress() {
    if (checkedIn && actualInAt) {
      const hoursSince = (Date.now() - new Date(actualInAt).getTime()) / 3_600_000;
      if (hoursSince > overdueHours) {
        setConfirmingOverdue(true);
        return;
      }
    }
    clock();
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        size="lg"
        onClick={handlePress}
        disabled={busy}
        variant={checkedIn ? undefined : tone === "light" ? undefined : "default"}
        className={cn(
          "h-12 w-full px-6 text-base font-bold sm:w-auto",
          checkedIn
            ? "bg-[var(--amber)] text-white hover:bg-[var(--amber)]/90"
            : "border-0 bg-gradient-to-r from-[var(--teal)] to-[var(--green)] text-white shadow-[0_8px_18px_rgba(25,169,157,0.45)] hover:brightness-105",
        )}
      >
        {locating ? <MapPin /> : checkedIn ? <LogOut strokeWidth={3} /> : <LogIn strokeWidth={3} />}
        {locating ? "Finding your location…" : pending ? "Saving…" : checkedIn ? "Check out" : "Check in"}
      </Button>
      {message ? (
        <p role="status" className={cn("text-sm", message.ok ? (tone === "light" ? "text-white" : "text-primary") : "text-destructive")}>
          {message.text}
        </p>
      ) : null}

      {confirmingOverdue ? (
        <div role="alertdialog" aria-modal className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-w-sm flex-col gap-4 rounded-lg border bg-card p-5 text-card-foreground shadow-lg">
            <p className="text-sm">
              We think this might have been a mistake. We think you might have forgotten to check out, since the duration of the
              shift is very high. The duration of your work time is very high. Do you want to regularize this entry quickly to
              avoid any complications or delay in pay credit?
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setConfirmingOverdue(false);
                  clock();
                }}
                disabled={busy}
              >
                Check out anyway
              </Button>
              <Button onClick={() => router.push(`/app/regularisation/new?shift=${shiftId}`)}>Regularize this quickly</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
