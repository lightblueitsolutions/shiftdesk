import { generateProtectedResourceMetadata, getPublicOrigin, metadataCorsOptionsRequestHandler } from "mcp-handler";

/**
 * RFC 9728 metadata: tells an AI app that /connect-ai signs users in through this project's
 * Supabase Auth OAuth 2.1 server. Answers at the root and at /connect-ai (and any other suffix
 * an app tries), always naming the one resource, /connect-ai.
 */
export function GET(req: Request) {
  const metadata = generateProtectedResourceMetadata({
    authServerUrls: [`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`],
    resourceUrl: `${getPublicOrigin(req)}/connect-ai`,
  });
  return new Response(JSON.stringify(metadata), {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "max-age=3600",
      "Content-Type": "application/json",
    },
  });
}

const options = metadataCorsOptionsRequestHandler();

export { options as OPTIONS };
