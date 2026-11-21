import "server-only";

import { APP_URL } from "@/lib/brand";
import { emailButton, emailShell } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/resend";
import { getTemplateBody } from "@/lib/notifications/templates-data";
import { brandVars, renderTemplate } from "@/lib/notifications/templates";
import { sendPush } from "@/lib/push/send";
import { getNotificationMasterToggles } from "@/lib/settings/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/** Whether to even attempt an email to doctors for this entity — the org-wide switch in Settings → Notifications. */
async function emailAllowed(entityId: string): Promise<boolean> {
  return (await getNotificationMasterToggles(entityId)).email;
}

/** The entity's display name for a template's {{entity_name}} — trade name if set, else the legal name. */
async function entityName(entityId: string): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("entities").select("legal_name, trade_name").eq("id", entityId).maybeSingle();
  return data?.trade_name || data?.legal_name || "";
}

/**
 * Tells every doctor named in `doctorIds` that their schedule changed.
 *
 * Deliberately one notification per publish, not a diff of what changed —
 * spec §15 names this as real added scope already; a doctor who wants the
 * detail opens My Schedule, which the email links straight to. Doctors with
 * no email on file (optional since v1.2) are silently skipped, not treated
 * as a failure. Push goes out alongside email (spec §10/§15) to every doctor
 * with a `users` login and at least one subscribed device — a doctor with
 * neither still gets nothing, same as before this was wired up.
 */
export async function notifySchedulePublished(doctorIds: string[]): Promise<void> {
  if (doctorIds.length === 0) return;
  const supabase = await createClient();
  const { data: doctors } = await supabase
    .from("doctors")
    .select("full_name, email, entity_id, user_id, home_branch_id")
    .in("id", [...new Set(doctorIds)]);
  if (!doctors || doctors.length === 0) return;

  const entityId = doctors[0].entity_id;
  const [canEmail, pushBody, name] = await Promise.all([
    emailAllowed(entityId),
    getTemplateBody(entityId, "push_shift_assigned"),
    entityName(entityId),
  ]);

  await Promise.allSettled(
    doctors.flatMap((d) => {
      const tasks: Promise<unknown>[] = [];
      if (d.email && canEmail) {
        tasks.push(
          sendEmail({
            to: d.email,
            subject: "Your ShiftDesk schedule has been updated",
            html: emailShell(
              `Hi ${d.full_name.split(" ")[0]}, your schedule has changed`,
              `<p>A roster change you're part of has just been published. Open My Schedule to see what's new.</p>${emailButton(`${APP_URL}/app/my-schedule`, "View my schedule")}`,
            ),
          }),
        );
      }
      if (d.user_id) {
        tasks.push(
          sendPush(
            d.entity_id,
            d.user_id,
            {
              title: "Your schedule has been updated",
              body: renderTemplate(pushBody, { doctor_name: d.full_name.split(" ")[0], ...brandVars(name) }),
              url: "/app/my-schedule",
            },
            d.home_branch_id,
          ),
        );
      }
      return tasks;
    }),
  );
}

/** Tells a doctor their leave request was decided — final decisions only, never the first of two approvals. */
export async function notifyLeaveDecision(requestId: string): Promise<void> {
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("leave_requests")
    .select("entity_id, status, decision_note, doctors(full_name, email, user_id, home_branch_id), leave_request_dates(leave_date)")
    .eq("id", requestId)
    .maybeSingle();

  if (!r || (r.status !== "approved" && r.status !== "rejected")) return;
  const doctor = r.doctors as unknown as { full_name: string; email: string | null; user_id: string | null; home_branch_id: string | null } | null;
  if (!doctor) return;

  const dates = (r.leave_request_dates ?? []).map((d) => d.leave_date).sort();
  const range = dates.length ? (dates.length === 1 ? dates[0] : `${dates[0]} to ${dates[dates.length - 1]}`) : "";
  const approved = r.status === "approved";
  const verb = approved ? "approved" : "rejected";
  const [canEmail, pushBody, name] = await Promise.all([
    emailAllowed(r.entity_id),
    getTemplateBody(r.entity_id, "push_leave_decision"),
    entityName(r.entity_id),
  ]);

  await Promise.allSettled([
    doctor.email && canEmail
      ? sendEmail({
          to: doctor.email,
          subject: `Your leave request was ${verb}`,
          html: emailShell(
            `Hi ${doctor.full_name.split(" ")[0]}, your leave request was ${verb}`,
            `<p>${range ? `For ${range}. ` : ""}${r.decision_note ? `Note from the approver: "${r.decision_note}"` : ""}</p>${emailButton(`${APP_URL}/app/leave/${requestId}`, "View request")}`,
          ),
        })
      : Promise.resolve(),
    doctor.user_id
      ? sendPush(
          r.entity_id,
          doctor.user_id,
          {
            title: `Your leave request was ${verb}`,
            body: renderTemplate(pushBody, {
              doctor_name: doctor.full_name.split(" ")[0],
              decision: verb,
              date_range: range ? `For ${range}` : "Open the request to see details.",
              ...brandVars(name),
            }),
            url: `/app/leave/${requestId}`,
          },
          doctor.home_branch_id,
        )
      : Promise.resolve(),
  ]);
}

/** Tells both doctors in a swap, or the one who raised it solo, that the final decision is in. */
export async function notifySwapDecision(swapId: string): Promise<void> {
  const supabase = await createClient();
  const { data: r } = await supabase
    .from("shift_swap_requests")
    .select(
      "entity_id, status, requester:doctors!shift_swap_requests_requester_fkey(full_name, email, user_id, home_branch_id), counterparty:doctors!shift_swap_requests_counterparty_fkey(full_name, email, user_id, home_branch_id)",
    )
    .eq("id", swapId)
    .maybeSingle();
  if (!r || (r.status !== "approved" && r.status !== "rejected")) return;

  type DoctorRef = { full_name: string; email: string | null; user_id: string | null; home_branch_id: string | null } | null;
  const requester = r.requester as unknown as DoctorRef;
  const counterparty = r.counterparty as unknown as DoctorRef;
  const approved = r.status === "approved";
  const verb = approved ? "approved" : "rejected";
  const [canEmail, pushBody, name] = await Promise.all([
    emailAllowed(r.entity_id),
    getTemplateBody(r.entity_id, "push_swap_decision"),
    entityName(r.entity_id),
  ]);

  await Promise.allSettled(
    [requester, counterparty].filter((d): d is NonNullable<DoctorRef> => !!d).flatMap((d) => {
      const tasks: Promise<unknown>[] = [];
      if (d.email && canEmail) {
        tasks.push(
          sendEmail({
            to: d.email,
            subject: `Your shift swap was ${verb}`,
            html: emailShell(
              `Hi ${d.full_name.split(" ")[0]}, the swap you're part of was ${verb}`,
              emailButton(`${APP_URL}/app/requests/swap/${swapId}`, "View request"),
            ),
          }),
        );
      }
      if (d.user_id) {
        tasks.push(
          sendPush(
            r.entity_id,
            d.user_id,
            {
              title: `Your shift swap was ${verb}`,
              body: renderTemplate(pushBody, { doctor_name: d.full_name.split(" ")[0], decision: verb, ...brandVars(name) }),
              url: `/app/requests/swap/${swapId}`,
            },
            d.home_branch_id,
          ),
        );
      }
      return tasks;
    }),
  );
}

/**
 * Tells one claiming doctor whether their claim on an open shift was
 * confirmed or turned down. `doctorId` is the claimant whose claim was just
 * decided — the caller must capture this *before* calling `confirm_offer`,
 * because a decline recycles the claims row's "won" status onto the next
 * claimant in line, so looking the winner up afterwards would name the
 * wrong doctor.
 */
export async function notifyOfferDecision(offerId: string, doctorId: string, confirmed: boolean): Promise<void> {
  const supabase = await createClient();
  const { data: r } = await supabase.from("shift_offers").select("entity_id, branch_id").eq("id", offerId).maybeSingle();
  if (!r) return;
  const { data: claimant } = await supabase.from("doctors").select("full_name, email, user_id").eq("id", doctorId).maybeSingle();
  if (!claimant) return;
  const verb = confirmed ? "confirmed" : "turned down";
  const [canEmail, pushBody, name] = await Promise.all([
    emailAllowed(r.entity_id),
    getTemplateBody(r.entity_id, "push_offer_decision"),
    entityName(r.entity_id),
  ]);

  await Promise.allSettled([
    claimant.email && canEmail
      ? sendEmail({
          to: claimant.email,
          subject: `Your shift claim was ${verb}`,
          html: emailShell(
            `Hi ${claimant.full_name.split(" ")[0]}, your claim on an open shift was ${verb}`,
            emailButton(`${APP_URL}/app/requests/offer/${offerId}`, "View request"),
          ),
        })
      : Promise.resolve(),
    claimant.user_id
      ? sendPush(
          r.entity_id,
          claimant.user_id,
          {
            title: `Your shift claim was ${verb}`,
            body: renderTemplate(pushBody, { doctor_name: claimant.full_name.split(" ")[0], decision: verb, ...brandVars(name) }),
            url: `/app/requests/offer/${offerId}`,
          },
          r.branch_id,
        )
      : Promise.resolve(),
  ]);
}

/**
 * Spec §8's "Late Check-in Alert": admin sets X minutes late occurring Y
 * times in a month; the selected recipient is emailed once that crossing
 * happens. Runs with the service-role client because this fires from a
 * doctor's own self check-in too, where the doctor has no read access to
 * the branch's alert settings — every query is pinned to `entityId` to keep
 * tenant isolation even though RLS is bypassed.
 *
 * Fires exactly once per crossing (the count below lands on `occurrences`
 * exactly), not on every late check-in after the threshold is already
 * crossed for the month.
 */
export async function notifyLateCheckinAlert(params: {
  entityId: string;
  branchId: string;
  doctorId: string;
  workDate: string;
  lateMinutes: number;
}): Promise<void> {
  const supabase = createAdminClient();
  const { data: branch } = await supabase
    .from("branches")
    .select("short_name, late_alert_threshold_minutes, late_alert_occurrences, late_alert_recipient_user_id")
    .eq("id", params.branchId)
    .eq("entity_id", params.entityId)
    .maybeSingle();

  const threshold = branch?.late_alert_threshold_minutes;
  const occurrences = branch?.late_alert_occurrences;
  const recipientId = branch?.late_alert_recipient_user_id;
  if (!threshold || !occurrences || !recipientId || params.lateMinutes < threshold) return;

  const monthStart = `${params.workDate.slice(0, 7)}-01`;
  const nextMonth = new Date(`${monthStart}T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);

  const [{ count }, { data: recipient }, { data: doctor }] = await Promise.all([
    supabase
      .from("attendance_records")
      .select("id", { count: "exact", head: true })
      .eq("entity_id", params.entityId)
      .eq("doctor_id", params.doctorId)
      .eq("branch_id", params.branchId)
      .gte("late_minutes", threshold)
      .gte("work_date", monthStart)
      .lt("work_date", nextMonth.toISOString().slice(0, 10)),
    supabase.from("users").select("full_name, email").eq("id", recipientId).eq("entity_id", params.entityId).maybeSingle(),
    supabase.from("doctors").select("full_name").eq("id", params.doctorId).eq("entity_id", params.entityId).maybeSingle(),
  ]);

  if (count !== occurrences || !recipient?.email || !doctor) return;

  await sendEmail({
    to: recipient.email,
    subject: `Late check-in alert — ${branch?.short_name ?? "a branch"}`,
    html: emailShell(
      `Hi ${recipient.full_name.split(" ")[0]}, a late check-in threshold was crossed`,
      `<p><strong>${doctor.full_name}</strong> has now checked in ${threshold}+ minutes late ${occurrences} time${occurrences === 1 ? "" : "s"} this month at ${branch?.short_name ?? "this branch"}.</p>${emailButton(`${APP_URL}/app/timesheets?doctor=${params.doctorId}`, "View attendance")}`,
    ),
  });
}
