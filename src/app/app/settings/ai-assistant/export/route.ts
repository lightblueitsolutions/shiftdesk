import { NextResponse, type NextRequest } from "next/server";

import { aiActivity, filtersFrom } from "@/lib/ai/data";
import { activityText } from "@/lib/ai/view";
import { can, getCurrentUser } from "@/lib/auth/session";
import { csvText } from "@/lib/csv";

/**
 * Everyone's AI Activity as CSV, for the same filters the screen shows (§22.7). Needs
 * ai_assistant.view, the same as the screen; the database checks it again.
 */
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user || !can(user, "ai_assistant.view")) return new NextResponse("Not found", { status: 404 });

  const filters = filtersFrom(Object.fromEntries(request.nextUrl.searchParams.entries()));
  const { data, error } = await aiActivity(true, filters, user.entity.timezone, 1000);
  if (error || !data) return new NextResponse("Could not export AI Activity.", { status: 400 });

  const when = new Intl.DateTimeFormat("en-GB", {
    timeZone: user.entity.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const header = ["Date and time", "User", "Role", "AI app", "Action", "Viewed or changed", "Result", "Record"];
  const lines = [
    header.map(csvText).join(","),
    ...data.map((r) =>
      [
        when.format(new Date(r.at)),
        r.user_name ?? "",
        r.role_name ?? "",
        r.ai_app ?? "",
        activityText(r),
        r.changed ? "Changed" : "Viewed",
        r.result === "refused" ? "Refused" : "Done",
        r.link ?? "",
      ]
        .map(csvText)
        .join(","),
    ),
  ];
  return new NextResponse(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="ai-activity.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
