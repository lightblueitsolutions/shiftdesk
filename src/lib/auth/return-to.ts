import "server-only";

import { cookies } from "next/headers";

const COOKIE = "sd_return_to";

/**
 * Only the AI-connector consent screen may be returned to. Anything else
 * would make this cookie an open redirect after sign-in.
 */
function isAllowed(path: string): boolean {
  return /^\/oauth\/consent\?authorization_id=[A-Za-z0-9_-]+$/.test(path);
}

/** Remembers where to send the user once sign-in (and any second factor) is done. */
export async function rememberReturnTo(path: string): Promise<void> {
  if (!isAllowed(path)) return;
  const store = await cookies();
  store.set(COOKIE, path, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 600 });
}

/**
 * Where a finished sign-in lands: the remembered consent screen, once, else /app.
 * Read-and-clear, so the detour happens only for the sign-in it was set for.
 */
export async function afterSignInPath(): Promise<string> {
  const store = await cookies();
  const saved = store.get(COOKIE)?.value;
  if (!saved) return "/app";
  try {
    store.delete(COOKIE);
  } catch {
    // A Server Component cannot write cookies; the 10-minute expiry clears it.
  }
  return isAllowed(saved) ? saved : "/app";
}
