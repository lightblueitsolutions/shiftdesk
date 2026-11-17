import { NextResponse } from "next/server";
import { connection } from "next/server";

/**
 * The commit the live deployment was built from. A tab still running an
 * older build compares this with the commit baked into its own bundle to
 * know a newer version has gone live.
 */
export async function GET() {
  await connection();
  return NextResponse.json(
    { version: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
