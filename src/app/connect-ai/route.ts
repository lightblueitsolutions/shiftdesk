import { createClient } from "@supabase/supabase-js";
import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { NextResponse, type NextRequest } from "next/server";

import { rememberReturnTo } from "@/lib/auth/return-to";
import { registerTools } from "@/lib/mcp/tools";
import { runAsBearer } from "@/lib/supabase/bearer";

/**
 * The one link (LBIT v6.1 §22.1): https://<product domain>/connect-ai, one MCP endpoint for
 * every tenant (Streamable HTTP). The token decides the tenant, never anything the AI sends.
 *
 * GET with `authorization_id`: Supabase's OAuth server sends the person's browser here (the
 * project's Authorization Path is /connect-ai); that goes on to the connect page,
 * /connect-ai/allow (§22.2). A person who opens the link in a browser lands on their AI
 * Assistant page. Anything else is MCP: POST, DELETE and the GET event stream, each with an
 * OAuth access token issued to an AI app. Without one the answer is 401 pointing at the
 * protected-resource document, so the app starts OAuth by itself.
 *
 * Whether the connection is live and every switch allows it is checked by the database on
 * every statement (app.session_uid, migration 20261213100000), not here.
 */

const mcp = createMcpHandler(registerTools, { serverInfo: { name: "ShiftDesk", version: "1.0.0" } });

// Only verifies the signature and expiry, and that the token was issued to an AI app.
const verifier = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const handler = withMcpAuth(
  (req) => runAsBearer(req.auth!.token, () => Promise.resolve(mcp(req))),
  async (_req, token) => {
    if (!token) return undefined;
    const { data } = await verifier.auth.getClaims(token);
    const claims = data?.claims;
    // A browser sign-in token has no client_id: only tokens issued to an AI app through
    // ShiftDesk's connect page are accepted here.
    if (!claims?.sub || claims.role !== "authenticated") return undefined;
    if (typeof claims.client_id !== "string" || !claims.client_id || typeof claims.session_id !== "string") return undefined;
    return {
      token,
      clientId: claims.client_id,
      scopes: [],
      expiresAt: claims.exp,
      extra: { userId: claims.sub },
    };
  },
  { required: true, resourceMetadataPath: "/.well-known/oauth-protected-resource/connect-ai" },
);

export async function GET(req: NextRequest) {
  const aid = req.nextUrl.searchParams.get("authorization_id");
  if (aid !== null) {
    const ok = /^[A-Za-z0-9_-]{8,200}$/.test(aid);
    // Any sign-in step on the way (including the fresh second step) comes back to this request.
    if (ok) await rememberReturnTo(`/connect-ai?authorization_id=${aid}`);
    return NextResponse.redirect(new URL(ok ? `/connect-ai/allow?authorization_id=${aid}` : "/connect-ai/allow", req.url));
  }
  if ((req.headers.get("accept") ?? "").includes("text/html")) {
    return NextResponse.redirect(new URL("/app/profile/ai-assistant", req.url));
  }
  return handler(req);
}

export { handler as POST, handler as DELETE };
