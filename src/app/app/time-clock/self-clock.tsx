"use client";

import { useState, useTransition } from "react";
import { LogIn, LogOut, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { selfClockAction } from "@/lib/timesheets/clock-actions";

/** Reads the device position, then asks the server to check the geofence and record the time. */
export function SelfClock({ shiftId, checkedIn }: { shiftId: string; checkedIn: boolean }) {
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
      <Button size="lg" onClick={clock} disabled={busy} variant={checkedIn ? "outline" : "default"} className="w-full sm:w-auto">
        {locating ? <MapPin /> : checkedIn ? <LogOut /> : <LogIn />}
        {locating ? "Finding your location…" : pending ? "Saving…" : checkedIn ? "Check out" : "Check in"}
      </Button>
      {message ? (
        <p role="status" className={message.ok ? "text-sm text-primary" : "text-sm text-destructive"}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
