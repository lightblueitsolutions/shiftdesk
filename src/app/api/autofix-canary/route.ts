import { connection, NextResponse } from "next/server";

import { canaryLabel } from "@/lib/autofix-canary";

export async function GET() {
  await connection();
  return NextResponse.json(
    { label: canaryLabel("canary") },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
