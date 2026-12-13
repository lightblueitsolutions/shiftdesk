import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";

import type { Database } from "@/types/database";

import { currentBearerToken } from "./bearer";

/**
 * Supabase client for Server Components, Route Handlers and Server Actions.
 * Still runs as the signed-in user, so RLS applies — use `createAdminClient`
 * only where privileged access is genuinely required.
 */
export async function createClient() {
  // supabase-js reads `Date.now()` on every query to check the session's
  // expiry. A cookie read alone still lets Cache Components prerender the
  // render (prefetch/runtime stage), where that read is an error, so wait
  // for the actual request before any query can start.
  await connection();

  const bearer = currentBearerToken();
  if (bearer) {
    return createSupabaseClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
      {
        global: { headers: { Authorization: `Bearer ${bearer}` } },
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      },
    );
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Server Components cannot set cookies. The middleware refreshes
            // the session on every request, so there is nothing to recover.
          }
        },
      },
    },
  );
}
