import "server-only";

import { APP_URL } from "@/lib/brand";
import { emailButton, emailShell } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/resend";
import { createClient } from "@/lib/supabase/server";

/**
 * Tells every doctor named in `doctorIds` that their schedule changed.
 *
 * Deliberately one notification per publish, not a diff of what changed —
 * spec §15 names this as real added scope already; a doctor who wants the
 * detail opens My Schedule, which the email links straight to. Doctors with
 * no email on file (optional since v1.2) are silently skipped, not treated
 * as a failure.
 */
export async function notifySchedulePublished(doctorIds: string[]): Promise<void> {
  if (doctorIds.length === 0) return;
  const supabase = await createClient();
  const { data: doctors } = await supabase
    .from("doctors")
    .select("full_name, email")
    .in("id", [...new Set(doctorIds)]);

  await Promise.allSettled(
    (doctors ?? [])
      .filter((d): d is { full_name: string; email: string } => Boolean(d.email))
      .map((d) =>
        sendEmail({
          to: d.email,
          subject: "Your ShiftDesk schedule has been updated",
          html: emailShell(
            `Hi ${d.full_name.split(" ")[0]}, your schedule has changed`,
            `<p>A roster change you're part of has just been published. Open My Schedule to see what's new.</p>${emailButton(`${APP_URL}/app/my-schedule`, "View my schedule")}`,
          ),
        }),
      ),
  );
}

/** Tells a doctor their leave request was decided — final decisions only, never the first of two approvals. */
export async function notifyLeaveDecision(requestId: string): Promise<void> {
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("leave_requests")
    .select("status, decision_note, doctors(full_name, email), leave_request_dates(leave_date)")
    .eq("id", requestId)
    .maybeSingle();

  if (!r || (r.status !== "approved" && r.status !== "rejected")) return;
  const doctor = r.doctors as unknown as { full_name: string; email: string | null } | null;
  if (!doctor?.email) return;

  const dates = (r.leave_request_dates ?? []).map((d) => d.leave_date).sort();
  const range = dates.length ? (dates.length === 1 ? dates[0] : `${dates[0]} to ${dates[dates.length - 1]}`) : "";
  const approved = r.status === "approved";

  await sendEmail({
    to: doctor.email,
    subject: `Your leave request was ${approved ? "approved" : "rejected"}`,
    html: emailShell(
      `Hi ${doctor.full_name.split(" ")[0]}, your leave request was ${approved ? "approved" : "rejected"}`,
      `<p>${range ? `For ${range}. ` : ""}${r.decision_note ? `Note from the approver: "${r.decision_note}"` : ""}</p>${emailButton(`${APP_URL}/app/leave/${requestId}`, "View request")}`,
    ),
  });
}
