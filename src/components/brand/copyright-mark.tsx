"use client";

import { useRef } from "react";

import { openProvisioningAction } from "@/lib/provisioning/entry";

const CLICKS = 5;
const WINDOW_MS = 3000;

/** A plain "©". Five clicks within three seconds opens the unlinked onboarding page; nothing about it looks or behaves clickable. */
export function CopyrightMark() {
  const clicks = useRef<number[]>([]);
  return (
    <span
      onClick={() => {
        const now = Date.now();
        clicks.current = [...clicks.current.filter((t) => now - t < WINDOW_MS), now];
        if (clicks.current.length >= CLICKS) {
          clicks.current = [];
          void openProvisioningAction();
        }
      }}
    >
      ©
    </span>
  );
}
