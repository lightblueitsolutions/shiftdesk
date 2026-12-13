import { createClient } from "@supabase/supabase-js";
import { createMcpHandler, withMcpAuth } from "mcp-handler";

import { registerTools } from "@/lib/mcp/tools";
import { runAsBearer } from "@/lib/supabase/bearer";

/**
 * The AI connector: one URL for every tenant. A user pastes it into their AI
 * app, signs in through Supabase Auth's OAuth server (consent screen at
 * /connect-ai), and every call then runs as that user — the token is what
 * decides the tenant, never anything the AI sends.
 */
const mcp = createMcpHandler(registerTools, { serverInfo: { name: "ShiftDesk", version: "1.0.0" } });

// Only verifies the signature and expiry; whether the login is still active
// is checked per call by getCurrentUser, under RLS.
const verifier = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const handler = withMcpAuth(
  (req) => runAsBearer(req.auth!.token, () => Promise.resolve(mcp(req))),
  async (_req, token) => {
    if (!token) return undefined;
    const { data } = await verifier.auth.getClaims(token);
    const claims = data?.claims;
    if (!claims?.sub || claims.role !== "authenticated") return undefined;
    return {
      token,
      clientId: typeof claims.client_id === "string" ? claims.client_id : "",
      scopes: [],
      expiresAt: claims.exp,
      extra: { userId: claims.sub },
    };
  },
  { required: true },
);

export { handler as GET, handler as POST, handler as DELETE };
