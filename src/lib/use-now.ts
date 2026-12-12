"use client";

import { useSyncExternalStore } from "react";

function subscribe(onTick: () => void) {
  const id = setInterval(onTick, 1000);
  return () => clearInterval(id);
}

// Whole seconds, so the snapshot stays equal between ticks.
const read = () => Math.floor(Date.now() / 1000) * 1000;
const none = () => null;

/**
 * The current time in epoch ms, ticking once a second — or null on the server
 * and during hydration. The clock is only read in the browser: a server read
 * is a prerender error under Cache Components, and would show the server's
 * moment rather than the visitor's anyway. Callers render a placeholder for
 * null.
 */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, read, none);
}
