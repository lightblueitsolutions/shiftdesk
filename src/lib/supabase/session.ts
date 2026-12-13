import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import type { Database } from "@/types/database";

/**
 * Refreshes the Supabase session on every request and writes any rotated auth
 * cookies onto the response.
 *
 * Without this, a session that expires mid-visit would leave Server Components
 * reading a stale token and the user apparently signed out at random.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // getClaims() refreshes an expired session (rotating the cookies above) and
  // verifies the JWT's signature against the project's ES256 public key, which
  // is fetched once and cached. Unlike getUser() it makes no auth-server round
  // trip per request, which was a fixed cost on every module click. Do not
  // replace it with getSession(), which trusts the cookie without verifying.
  await supabase.auth.getClaims();

  return response;
}
