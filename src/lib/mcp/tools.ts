import "server-only";

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

import { can, canSelf, canUseMcp, getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { addDays, todayIn } from "@/lib/dates";
import { listLeave } from "@/lib/leave/data";
import { doctorDays } from "@/lib/me/data";
import { getWeek, listActiveBranches } from "@/lib/schedule/data";
import { getDay } from "@/lib/timesheets/data";

/**
 * Read-only tools for the AI connector. Every tool runs as the connected
 * user: the bearer token reaches Supabase, so RLS limits rows to that user's
 * entity and branches, and each tool repeats the permission check its screen
 * in the app makes. Nothing here may use the admin client.
 *
 * Wage and pay figures are deliberately left out.
 */

const DENIED = "You do not have permission to perform this action.";
const MAX_DAYS = 31;

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const ok = (value: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(value) }] });
const fail = (message: string): ToolResult => ({ content: [{ type: "text", text: message }], isError: true });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

async function withUser(fn: (user: CurrentUser) => Promise<ToolResult>): Promise<ToolResult> {
  const user = await getCurrentUser();
  if (!user) return fail("This ShiftDesk login is not active. Reconnect the app and sign in again.");
  if (user.mustChangePassword) return fail("Sign in to ShiftDesk in a browser and change your password first.");
  if (!canUseMcp(user)) return fail("MCP is turned off for this login. Ask your ShiftDesk administrator.");
  return fn(user);
}

function range(user: CurrentUser, from: string | undefined, days: number | undefined) {
  const start = from ?? todayIn(user.entity.timezone);
  const length = Math.min(Math.max(days ?? 7, 1), MAX_DAYS);
  return { start, end: addDays(start, length - 1), length };
}

export function registerTools(server: McpServer) {
  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description: "The signed-in ShiftDesk user, their organisation, today's date there, and their branches.",
      annotations: { readOnlyHint: true },
    },
    () =>
      withUser(async (user) =>
        ok({
          name: user.fullName,
          username: user.username,
          organisation: user.entity.name,
          timezone: user.entity.timezone,
          today: todayIn(user.entity.timezone),
          isDoctor: user.doctorId !== null,
          branches: await listActiveBranches(),
        }),
      ),
  );

  server.registerTool(
    "my_schedule",
    {
      title: "My schedule",
      description:
        "The signed-in doctor's own shifts, off days, leave and attendance for a date range (default: the next 7 days from today, at most 31).",
      inputSchema: z.object({ from: isoDate.optional(), days: z.number().int().min(1).max(MAX_DAYS).optional() }),
      annotations: { readOnlyHint: true },
    },
    ({ from, days }) =>
      withUser(async (user) => {
        if (!canSelf(user, "self.schedule")) return fail(DENIED);
        if (!user.doctorId) return fail("This login has no doctor record, so it has no schedule of its own.");
        const r = range(user, from, days);
        const rows = await doctorDays(user.doctorId, r.start, r.end);
        return ok(
          rows.map((d) => ({
            date: d.date,
            type: d.dayType,
            start: d.start,
            end: d.end,
            branch: d.branchName,
            draft: d.draft,
            note: d.note,
            attendance: d.attendance && {
              status: d.attendance.status,
              checkIn: d.attendance.actualIn,
              checkOut: d.attendance.actualOut,
              lateMinutes: d.attendance.lateMinutes,
            },
          })),
        );
      }),
  );

  server.registerTool(
    "roster",
    {
      title: "Roster",
      description:
        "Who works when: every doctor's shifts for a date range (default: 7 days from today, at most 31), optionally for one branch (id from whoami).",
      inputSchema: z.object({ from: isoDate.optional(), days: z.number().int().min(1).max(MAX_DAYS).optional(), branchId: z.uuid().optional() }),
      annotations: { readOnlyHint: true },
    },
    ({ from, days, branchId }) =>
      withUser(async (user) => {
        if (!can(user, "schedule.view")) return fail(DENIED);
        const r = range(user, from, days);
        const week = await getWeek(r.start, branchId ?? null, r.length);
        const names = new Map(week.doctors.map((d) => [d.id, d.fullName]));
        return ok(
          week.shifts.map((s) => ({
            date: s.date,
            doctor: names.get(s.doctorId) ?? s.doctorId,
            type: s.dayType,
            start: s.start,
            end: s.end,
            branch: s.branchName,
            published: s.published,
          })),
        );
      }),
  );

  server.registerTool(
    "attendance",
    {
      title: "Attendance for a day",
      description:
        "Check-ins and check-outs for every scheduled shift on one day (default: today), optionally for one branch (id from whoami).",
      inputSchema: z.object({ date: isoDate.optional(), branchId: z.uuid().optional() }),
      annotations: { readOnlyHint: true },
    },
    ({ date, branchId }) =>
      withUser(async (user) => {
        if (!can(user, "timesheets.view")) return fail(DENIED);
        const rows = await getDay(date ?? todayIn(user.entity.timezone), branchId ?? null);
        return ok(
          rows.map((t) => ({
            doctor: t.doctorName,
            branch: t.branchName,
            scheduled: `${t.start}-${t.end}`,
            status: t.record?.status ?? "scheduled",
            checkIn: t.record?.actualIn ?? null,
            checkOut: t.record?.actualOut ?? null,
            lateMinutes: t.record?.lateMinutes ?? null,
          })),
        );
      }),
  );

  server.registerTool(
    "leave_requests",
    {
      title: "Leave requests",
      description:
        "Leave requests the user may see (a doctor sees their own), filtered by status. 50 per page; 'more' says whether another page exists.",
      inputSchema: z.object({
        status: z.enum(["pending", "approved", "rejected", "withdrawn", "expired", "all"]).optional(),
        page: z.number().int().min(1).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    ({ status, page }) =>
      withUser(async (user) => {
        if (!canSelf(user, "self.leave")) return fail(DENIED);
        const s = status ?? "pending";
        const { rows, more } = await listLeave(s === "all" ? null : s, null, page ?? 1);
        return ok({
          more,
          requests: rows.map((l) => ({
            doctor: l.doctorName,
            type: l.typeName,
            status: l.status,
            dates: l.dates,
            days: l.daysCount,
            reason: l.reason,
            overQuota: l.overQuota,
            decidedBy: l.approverName,
            decisionNote: l.decisionNote,
          })),
        });
      }),
  );
}
