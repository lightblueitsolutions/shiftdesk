import { NextResponse, type NextRequest } from "next/server";

import { sweepExpiredRequests } from "@/lib/email/notify";
import { runScheduledAlerts } from "@/lib/reports/scheduled-alerts";

/**
 * Vercel Cron hits this once a day (see vercel.json). It runs all four
 * spec §14 scheduled alerts — daily/weekly/monthly overtime, 7th-consecutive-day
 * — for every tenant in one pass, then marks overdue swaps and open shifts
 * expired and sends their auto-rejected notices.
 *
 * Vercel sends `Authorization: Bearer $CRON_SECRET` on cron-invoked requests
 * once that env var is set; without it, any caller who knows the path could
 * trigger a duplicate send, so the route refuses to run until it's set.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new NextResponse("CRON_SECRET not configured", { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const result = await runScheduledAlerts();
  const expired = await sweepExpiredRequests();
  return NextResponse.json({ ...result, expired });
}
