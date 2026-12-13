import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Lets server code run as a user identified by an `Authorization: Bearer`
 * token (the AI connector at /connect-ai) instead of the session cookie.
 *
 * While `runAsBearer` is active, `createClient` from ./server sends that token
 * to Supabase, so every existing data function and `getCurrentUser` run under
 * the same RLS and permission checks they do for a browser session. Nothing
 * here grants access of its own.
 */
const store = new AsyncLocalStorage<{ token: string }>();

export function runAsBearer<T>(token: string, fn: () => Promise<T>): Promise<T> {
  return store.run({ token }, fn);
}

export function currentBearerToken(): string | null {
  return store.getStore()?.token ?? null;
}
