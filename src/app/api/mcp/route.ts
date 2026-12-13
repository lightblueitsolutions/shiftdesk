import { NextResponse, type NextRequest } from "next/server";

/**
 * The AI connector moved to /connect-ai (LBIT v6.1 §22.1). This old address only says so:
 * 410 Gone with the new link, so an AI app shows the person what to change. A connection made
 * here before has to be made again from the new link, through ShiftDesk's connect page.
 */
function gone(req: NextRequest) {
  const url = new URL("/connect-ai", req.url).toString();
  return NextResponse.json(
    {
      error: "moved",
      error_description: `ShiftDesk's AI connector has moved. Remove this connector and add ${url} instead.`,
      url,
    },
    { status: 410, headers: { link: `<${url}>; rel="alternate"`, "cache-control": "no-store" } },
  );
}

export function GET(req: NextRequest) {
  if ((req.headers.get("accept") ?? "").includes("text/html")) {
    return NextResponse.redirect(new URL("/app/profile/ai-assistant", req.url), 308);
  }
  return gone(req);
}

export { gone as POST, gone as DELETE };
