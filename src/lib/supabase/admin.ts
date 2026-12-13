import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

/**
 * Supabase client holding the service role key.
 *
 * This client bypasses Row Level Security completely, which means it bypasses
 * tenant isolation — the one guarantee the whole schema is built around. Use it
 * only where that is unavoidable and the tenant scope is enforced in the
 * surrounding code:
 *
 *   - resolving a username to an email at sign-in, before any session exists
 *   - platform-admin provisioning of a new Entity
 *   - scheduled jobs that legitimately run across tenants
 *   - a doctor's own check-in, after the server has checked the shift and
 *     the geofence (doctors cannot write attendance rows themselves)
 *   - creating a doctor's sign-in account
 *
 * Everything else belongs on `createClient` from ./server, which runs as the
 * signed-in user and is subject to RLS.
 *
 * The `server-only` import above makes importing this from a Client Component a
 * build error rather than a leaked service key.
 */
export function createAdminClient() {
  // SUPABASE_SECRET_KEY is the shared LBIT name; SUPABASE_SERVICE_ROLE_KEY is the old one, kept as a fallback.
  const serviceRoleKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!serviceRoleKey) {
    throw new Error(
      "SUPABASE_SECRET_KEY (or the older SUPABASE_SERVICE_ROLE_KEY) is not set. It is required for sign-in and tenant provisioning.",
    );
  }

  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    serviceRoleKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}
