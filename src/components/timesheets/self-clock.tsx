"use client";

import { useState, useTransition } from "react";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { selfClockAction } from "@/lib/timesheets/clock-actions";

/**
 * Reads the device position, then asks the server to check the geofence and
 * record the time. Check-out is always the amber/warning tone so it reads as
 * a distinct, deliberate action from check-in, never a same-colored toggle.
 * `tone="light"` is for placing this on the navy dashboard card, where the
 * default navy check-in button would otherwise blend into the background.
 */
export function SelfClock({
  shiftId,
  checkedIn,
  tone = "default",
}: {
  shiftId: string;
  checkedIn: boolean;
  tone?: "default" | "light";
}) {
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [locating, setLocating] = useState(false);
  const [pending, startTransition] = useTransition();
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

  return (
    <div className="flex flex-col gap-2">
      <Button
        size="lg"
        onClick={clock}
        disabled={busy}
        variant={checkedIn ? undefined : tone === "light" ? undefined : "default"}
        className={cn(
          "w-full sm:w-auto",
          checkedIn
            ? "bg-[var(--amber)] text-white hover:bg-[var(--amber)]/90"
            : tone === "light" && "bg-white text-primary hover:bg-white/90",
        )}
      >
        {locating ? <MapPin /> : checkedIn ? <LogOut /> : <LogIn />}
        {locating ? "Finding your location…" : pending ? "Saving…" : checkedIn ? "Check out" : "Check in"}
      </Button>
      {message ? (
        <p role="status" className={cn("text-sm", message.ok ? (tone === "light" ? "text-white" : "text-primary") : "text-destructive")}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
