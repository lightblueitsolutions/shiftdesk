import "server-only";

import { APP_URL } from "@/lib/brand";
import { addDays, dayOfWeek, todayIn } from "@/lib/dates";
import { emailButton, emailShell } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/resend";
import { findConsecutiveRuns, hoursFromMinutes, sumOtMinutesByDoctor } from "@/lib/reports/calculations";
import { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

type Branch = {
  id: string;
  entity_id: string;
  short_name: string;
  scheduled_alert_recipient_user_id: string;
};

type OtRow = { doctor_id: string; ot_minutes: number | null; doctors: { full_name: string } | null };

/**
 * Spec §14's four scheduled alerts (daily OT, weekly OT, monthly OT,
 * 7th-consecutive-day), run for every branch that has a recipient
 * configured. Deployed as a single daily Vercel Cron hit rather than four
 * separate Supabase Edge Functions (the spec's literal suggestion) to reuse
 * the existing Resend wrapper and email templates — see the branch form's
 * "Scheduled report alerts" card for the admin-facing side of this.
 *
 * Runs with the service-role client because it iterates every tenant in one
 * pass; every query stays pinned to `entity_id` to keep isolation even
 * though RLS is bypassed. "Yesterday" is computed per entity's own
 * timezone, since one cron firing serves tenants in different zones.
 */
export async function runScheduledAlerts(): Promise<{ branchesChecked: number; emailsSent: number }> {
  const supabase = createAdminClient();

  const { data: branches } = await supabase
    .from("branches")
    .select("id, entity_id, short_name, scheduled_alert_recipient_user_id")
    .not("scheduled_alert_recipient_user_id", "is", null);
  const scoped = (branches ?? []) as Branch[];
  if (scoped.length === 0) return { branchesChecked: 0, emailsSent: 0 };

  const entityIds = [...new Set(scoped.map((b) => b.entity_id))];
  const { data: entities } = await supabase.from("entities").select("id, timezone").in("id", entityIds);
  const tzByEntity = new Map((entities ?? []).map((e) => [e.id, e.timezone || "Asia/Kolkata"]));

  let emailsSent = 0;
  for (const branch of scoped) {
    const yesterday = addDays(todayIn(tzByEntity.get(branch.entity_id) ?? "Asia/Kolkata"), -1);
    emailsSent += await runBranchAlerts(supabase, branch, yesterday);
  }

  return { branchesChecked: scoped.length, emailsSent };
}

async function recipientOf(supabase: AdminClient, branch: Branch) {
  const { data } = await supabase
    .from("users")
    .select("full_name, email")
    .eq("id", branch.scheduled_alert_recipient_user_id)
    .eq("entity_id", branch.entity_id)
    .maybeSingle();
  return data?.email ? { email: data.email } : null;
}

function otListHtml(rows: { name: string; hours: number }[]) {
  return `<ul>${rows
    .sort((a, b) => b.hours - a.hours)
    .map((r) => `<li>${r.name} — ${r.hours}h OT</li>`)
    .join("")}</ul>`;
}

async function runBranchAlerts(supabase: AdminClient, branch: Branch, yesterday: string): Promise<number> {
  const recipient = await recipientOf(supabase, branch);
  if (!recipient) return 0;

  let sent = 0;

  const { data: dailyOt } = await supabase
    .from("attendance_records")
    .select("doctor_id, ot_minutes, doctors(full_name)")
    .eq("entity_id", branch.entity_id)
    .eq("branch_id", branch.id)
    .eq("work_date", yesterday)
    .gt("ot_minutes", 0);
  if (dailyOt && dailyOt.length > 0) {
    const rows = (dailyOt as unknown as OtRow[]).map((r) => ({
      name: r.doctors?.full_name ?? "—",
      hours: hoursFromMinutes(r.ot_minutes ?? 0),
    }));
    await sendEmail({
      to: recipient.email,
      subject: `Daily overtime — ${branch.short_name}, ${yesterday}`,
      html: emailShell(
        `Overtime at ${branch.short_name} on ${yesterday}`,
        `${otListHtml(rows)}${emailButton(`${APP_URL}/app/reports?report=ot-weekly&branch=${branch.id}`, "View overtime report")}`,
      ),
    });
    sent++;
  }

  const { data: workingShifts } = await supabase
    .from("shifts")
    .select("doctor_id, shift_date, doctors(full_name)")
    .eq("branch_id", branch.id)
    .eq("day_type", "working")
    .gte("shift_date", addDays(yesterday, -9))
    .lte("shift_date", yesterday);
  const datesByDoctor = new Map<string, string[]>();
  const namesByDoctor = new Map<string, string>();
  for (const s of (workingShifts ?? []) as unknown as { doctor_id: string; shift_date: string; doctors: { full_name: string } | null }[]) {
    datesByDoctor.set(s.doctor_id, [...(datesByDoctor.get(s.doctor_id) ?? []), s.shift_date]);
    namesByDoctor.set(s.doctor_id, s.doctors?.full_name ?? "—");
  }
  // length === 7 exactly, so the alert fires once, the day the run first crosses the threshold.
  const sevenDayHits = findConsecutiveRuns(datesByDoctor).filter((r) => r.end === yesterday && r.length === 7);
  if (sevenDayHits.length > 0) {
    await sendEmail({
      to: recipient.email,
      subject: `7th consecutive day — ${branch.short_name}`,
      html: emailShell(
        `7 days in a row with no day off at ${branch.short_name}`,
        `<ul>${sevenDayHits.map((r) => `<li>${namesByDoctor.get(r.doctorId) ?? "—"} — ${r.start} to ${r.end}</li>`).join("")}</ul>${emailButton(`${APP_URL}/app/reports?report=seventh-day&branch=${branch.id}`, "View report")}`,
      ),
    });
    sent++;
  }

  // Weekly roll-up, the day a Sunday–Saturday roster week closes (B-18:
  // overtime weeks match the roster week).
  if (dayOfWeek(yesterday) === 6) {
    const weekStart = addDays(yesterday, -6);
    if (await sendOtRollup(supabase, branch, recipient.email, weekStart, yesterday, "Weekly overtime", "ot-weekly", `week of ${weekStart}`)) {
      sent++;
    }
  }

  // Monthly roll-up, the day a calendar month closes.
  const month = yesterday.slice(0, 7);
  if (addDays(yesterday, 1).slice(0, 7) !== month) {
    if (await sendOtRollup(supabase, branch, recipient.email, `${month}-01`, yesterday, "Monthly overtime", "ot-monthly", month)) {
      sent++;
    }
  }

  return sent;
}

async function sendOtRollup(
  supabase: AdminClient,
  branch: Branch,
  recipientEmail: string,
  from: string,
  to: string,
  label: string,
  reportKey: "ot-weekly" | "ot-monthly",
  period: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("attendance_records")
    .select("doctor_id, ot_minutes, doctors(full_name)")
    .eq("entity_id", branch.entity_id)
    .eq("branch_id", branch.id)
    .gte("work_date", from)
    .lte("work_date", to)
    .gt("ot_minutes", 0);
  const records = (data ?? []) as unknown as OtRow[];
  if (records.length === 0) return false;

  const names = new Map(records.map((r) => [r.doctor_id, r.doctors?.full_name ?? "—"]));
  const sums = sumOtMinutesByDoctor(records);
  const rows = [...sums.entries()].map(([id, minutes]) => ({ name: names.get(id) ?? "—", hours: hoursFromMinutes(minutes) }));

  await sendEmail({
    to: recipientEmail,
    subject: `${label} — ${branch.short_name}, ${period}`,
    html: emailShell(
      `${label} at ${branch.short_name}, ${period}`,
      `${otListHtml(rows)}${emailButton(`${APP_URL}/app/reports?report=${reportKey}&branch=${branch.id}`, "View overtime report")}`,
    ),
  });
  return true;
}
