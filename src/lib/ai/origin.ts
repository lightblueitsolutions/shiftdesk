import "server-only";

import { headers } from "next/headers";

import { APP_URL } from "@/lib/brand";
import { CONNECT_PATH } from "@/lib/ai/view";

/** This deployment's own origin, so a preview shows its own connect link (§22.1). */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host || !/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)) return APP_URL;
  const proto = h.get("x-forwarded-proto") === "http" || host.startsWith("localhost") ? "http" : "https";
  return `${proto}://${host}`;
}

/** The one link a user pastes into their AI app. */
export async function connectLink(): Promise<string> {
  return `${await requestOrigin()}${CONNECT_PATH}`;
}
