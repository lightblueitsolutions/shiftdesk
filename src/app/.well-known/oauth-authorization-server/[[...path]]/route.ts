import { metadataCorsOptionsRequestHandler } from "mcp-handler";

/**
 * RFC 8414 metadata for AI apps that look for the authorization server on the resource's own
 * origin rather than following the protected-resource document: a copy of Supabase Auth's own
 * document, so every endpoint in it stays Supabase's.
 */
export async function GET() {
  const upstream = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/.well-known/oauth-authorization-server/auth/v1`;
  const res = await fetch(upstream, { next: { revalidate: 3600 } });
  if (!res.ok) return new Response(JSON.stringify({ error: "unavailable" }), { status: 502, headers: { "Content-Type": "application/json" } });
  return new Response(await res.text(), {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "max-age=3600",
      "Content-Type": "application/json",
    },
  });
}

const options = metadataCorsOptionsRequestHandler();

export { options as OPTIONS };
