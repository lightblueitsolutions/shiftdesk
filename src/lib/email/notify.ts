import "server-only";

import { APP_URL } from "@/lib/brand";
import { formatDayWithWeekday } from "@/lib/dates";
import { emailButton, emailShell } from "@/lib/email/template";
import { sendEmail } from "@/lib/email/resend";
import { dispatch, stageApprovers } from "@/lib/notifications/dispatch";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * One function per workflow step that tells people about it. Each loads the
 * facts the message needs and hands them to `dispatch`, which decides — from
 * the entity's Settings → Notifications rules — whether it goes out by push,
 * email, both or neither, to whom, and in what words.
 *
 * Loaded with the service-role client because the caller may not be able to
 * read everything the message names (a doctor cannot read their approver's
 * row); every id passed in is one the caller has just acted on, and the
 * entity is always taken from the row itself.
 */

const db = () => createAdminClient();

const day = formatDayWithWeekday;

function shiftText(s: { shift_date: string; start_time: string | null; end_time: string | null } | null): string {
  if (!s) return "";
  const times = s.start_time && s.end_time ? `, ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}` : "";
  return `${day(s.shift_date)}${times}`;
}

function dateRange(dates: string[]): string {
  const sorted = [...dates].sort();
  if (sorted.length === 0) return "";
  return sorted.length === 1 ? day(sorted[0]) : `${day(sorted[0])} to ${day(sorted[sorted.length - 1])}`;
}

/** Tells each doctor on a publish that their roster changed — one send per home branch, so each branch's own switch and manager apply. */
export async function notifySchedulePublished(doctorIds: string[], actorUserId?: string | null): Promise<void> {
  if (doctorIds.length === 0) return;
  const { data: doctors } = await db().from("doctors").select("id, full_name, entity_id, home_branch_id").in("id", [...new Set(doctorIds)]);
  const byBranch = new Map<string, { entityId: string; branchId: string | null; ids: string[]; names: string[] }>();
  for (const d of doctors ?? []) {
    const key = `${d.entity_id}:${d.home_branch_id ?? ""}`;
    const g = byBranch.get(key) ?? { entityId: d.entity_id, branchId: d.home_branch_id, ids: [], names: [] };
    g.ids.push(d.id);
    g.names.push(d.full_name);
    byBranch.set(key, g);
  }
  await Promise.all(
    [...byBranch.values()].map((g) =>
      dispatch({
        entityId: g.entityId,
        event: "schedule_published",
        branchId: g.branchId,
        doctorIds: g.ids,
        vars: { doctor_name: g.names.join(", ") },
        url: "/app/my-schedule",
        actorUserId,
      }),
    ),
  );
}

/**
 * Tells a doctor a shift was deleted off their roster after it had already
 * been published. The shift row is gone by the time this runs, so every
 * fact it needs is passed in rather than re-queried.
 */
export async function notifyShiftRemoved(params: {
  entityId: string;
  doctorId: string;
  branchId: string | null;
  date: string;
  start: string | null;
  end: string | null;
  actorUserId?: string | null;
}): Promise<void> {
  await dispatch({
    entityId: params.entityId,
    event: "shift_removed",
    branchId: params.branchId,
    doctorIds: [params.doctorId],
    vars: { shift: shiftText({ shift_date: params.date, start_time: params.start, end_time: params.end }) },
    url: "/app/my-schedule",
    actorUserId: params.actorUserId,
  });
}

/**
 * Tells a doctor a shift that had already been published was just edited —
 * doctor, timing, branch or note. Takes the shift as it was *before* the
 * edit (the old state is what the doctor last saw published; the row itself
 * may already be back to draft by the time this runs).
 */
export async function notifyShiftChanged(params: {
  entityId: string;
  doctorId: string;
  branchId: string | null;
  date: string;
  start: string | null;
  end: string | null;
  actorUserId?: string | null;
}): Promise<void> {
  await dispatch({
    entityId: params.entityId,
    event: "shift_changed",
    branchId: params.branchId,
    doctorIds: [params.doctorId],
    vars: { shift: shiftText({ shift_date: params.date, start_time: params.start, end_time: params.end }) },
    url: "/app/my-schedule",
    actorUserId: params.actorUserId,
  });
}

type LeaveFacts = {
  entityId: string;
  doctorId: string;
  branchId: string | null;
  status: string;
  vars: Record<string, string>;
};

async function leaveFacts(requestId: string): Promise<LeaveFacts | null> {
  const { data: r } = await db()
    .from("leave_requests")
    .select("entity_id, doctor_id, status, days_count, reason, decision_note, doctors(full_name, home_branch_id), leave_types(name), leave_request_dates(leave_date)")
    .eq("id", requestId)
    .maybeSingle();
  if (!r) return null;
  const doctor = r.doctors as unknown as { full_name: string; home_branch_id: string | null } | null;
  const type = r.leave_types as unknown as { name: string } | null;
  return {
    entityId: r.entity_id,
    doctorId: r.doctor_id,
    branchId: doctor?.home_branch_id ?? null,
    status: r.status,
    vars: {
      doctor_name: doctor?.full_name ?? "A doctor",
      leave_type: type?.name ?? "Leave",
      date_range: dateRange((r.leave_request_dates ?? []).map((d) => d.leave_date)),
      days: String(r.days_count),
      reason: r.reason ?? "",
      decision_note: r.decision_note ? `Note from the approver: "${r.decision_note}"` : "",
    },
  };
}

/**
 * A leave request was filed. An auto-approved one goes straight to the
 * doctor as approved; a pending one goes to the first approver.
 */
export async function notifyLeaveFiled(requestId: string, actorUserId?: string | null): Promise<void> {
  const f = await leaveFacts(requestId);
  if (!f) return;
  if (f.status === "approved") return notifyLeaveDecision(requestId, actorUserId);
  if (f.status !== "pending") return;
  await dispatch({
    entityId: f.entityId,
    event: "leave_awaiting_approval",
    branchId: f.branchId,
    doctorIds: [f.doctorId],
    approverUserIds: await stageApprovers(f.entityId, f.doctorId, "leave", "first"),
    vars: f.vars,
    url: `/app/leave/${requestId}`,
    actorUserId,
  });
}

/** A leave request passed its first of two approvals and now waits on the second approver. */
export async function notifyLeaveSecondStage(requestId: string, actorUserId?: string | null): Promise<void> {
  const f = await leaveFacts(requestId);
  if (!f || f.status !== "pending") return;
  await dispatch({
    entityId: f.entityId,
    event: "leave_awaiting_approval",
    branchId: f.branchId,
    doctorIds: [f.doctorId],
    approverUserIds: (await stageApprovers(f.entityId, f.doctorId, "leave", "second")) ?? [],
    vars: f.vars,
    url: `/app/leave/${requestId}`,
    actorUserId,
  });
}

/** Final decisions only, never the first of two approvals. */
export async function notifyLeaveDecision(requestId: string, actorUserId?: string | null): Promise<void> {
  const f = await leaveFacts(requestId);
  if (!f || (f.status !== "approved" && f.status !== "rejected")) return;
  await dispatch({
    entityId: f.entityId,
    event: f.status === "approved" ? "leave_approved" : "leave_rejected",
    branchId: f.branchId,
    doctorIds: [f.doctorId],
    vars: f.vars,
    url: `/app/leave/${requestId}`,
    actorUserId,
  });
}

async function regularisationFacts(requestId: string) {
  const { data: r } = await db()
    .from("regularisation_requests")
    .select("entity_id, doctor_id, status, reason, decision_note, submitted_in_at, submitted_out_at, doctors(full_name, home_branch_id), shifts(shift_date, branch_id), entities(timezone)")
    .eq("id", requestId)
    .maybeSingle();
  if (!r) return null;
  const doctor = r.doctors as unknown as { full_name: string; home_branch_id: string | null } | null;
  const shift = r.shifts as unknown as { shift_date: string; branch_id: string | null } | null;
  const tz = (r.entities as unknown as { timezone: string } | null)?.timezone ?? "Asia/Kolkata";
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: tz });
  return {
    entityId: r.entity_id,
    doctorId: r.doctor_id,
    branchId: shift?.branch_id ?? doctor?.home_branch_id ?? null,
    status: r.status,
    vars: {
      doctor_name: doctor?.full_name ?? "A doctor",
      date: shift ? day(shift.shift_date) : "",
      submitted_in: time(r.submitted_in_at),
      submitted_out: time(r.submitted_out_at),
      reason: r.reason,
      decision_note: r.decision_note ? `Note from the approver: "${r.decision_note}"` : "",
    },
  };
}

/** A time correction is waiting on an approver: just submitted (`first`), or past its first of two approvals (`second`). */
export async function notifyRegularisationAwaiting(requestId: string, stage: "first" | "second", actorUserId?: string | null): Promise<void> {
  const f = await regularisationFacts(requestId);
  if (!f || f.status !== "pending") return;
  const named = await stageApprovers(f.entityId, f.doctorId, "regularisation", stage);
  await dispatch({
    entityId: f.entityId,
    event: "regularisation_awaiting_approval",
    branchId: f.branchId,
    doctorIds: [f.doctorId],
    approverUserIds: stage === "second" ? (named ?? []) : named,
    vars: f.vars,
    url: `/app/regularisation/${requestId}`,
    actorUserId,
  });
}

export async function notifyRegularisationDecision(requestId: string, actorUserId?: string | null): Promise<void> {
  const f = await regularisationFacts(requestId);
  if (!f || (f.status !== "approved" && f.status !== "rejected")) return;
  await dispatch({
    entityId: f.entityId,
    event: f.status === "approved" ? "regularisation_approved" : "regularisation_rejected",
    branchId: f.branchId,
    doctorIds: [f.doctorId],
    vars: f.vars,
    url: `/app/regularisation/${requestId}`,
    actorUserId,
  });
}

/**
 * Tells the right people where a swap now stands, whatever step just ran:
 * waiting on the other doctor, waiting on an approver, approved, rejected or
 * expired. Called after every swap step, so a tenant that skips the
 * counterparty or approver stage still gets the right single message.
 */
export async function notifySwapState(swapId: string, actorUserId?: string | null): Promise<void> {
  const { data: r } = await db()
    .from("shift_swap_requests")
    .select(
      "entity_id, status, note, rejection_reason, requester_doctor_id, counterparty_doctor_id, requester:doctors!shift_swap_requests_requester_fkey(full_name), counterparty:doctors!shift_swap_requests_counterparty_fkey(full_name), shift:shifts!shift_swap_requests_requester_shift_fkey(shift_date, start_time, end_time, branch_id)",
    )
    .eq("id", swapId)
    .maybeSingle();
  if (!r) return;
  const shift = r.shift as unknown as { shift_date: string; start_time: string | null; end_time: string | null; branch_id: string | null } | null;
  const requester = (r.requester as unknown as { full_name: string } | null)?.full_name ?? "A doctor";
  const counterparty = (r.counterparty as unknown as { full_name: string } | null)?.full_name ?? "a colleague";
  const both = [r.requester_doctor_id, r.counterparty_doctor_id];
  const plan = {
    pending_counterparty: { event: "swap_requested", doctors: [r.counterparty_doctor_id] },
    pending_approver: { event: "swap_awaiting_approval", doctors: both },
    approved: { event: "swap_approved", doctors: both },
    rejected: { event: "swap_rejected", doctors: both },
    expired: { event: "swap_expired", doctors: both },
  } as const;
  const step = plan[r.status as keyof typeof plan];
  if (!step) return;
  await dispatch({
    entityId: r.entity_id,
    event: step.event,
    branchId: shift?.branch_id ?? null,
    doctorIds: [...step.doctors],
    vars: {
      doctor_name: requester,
      requester_name: requester,
      counterparty_name: counterparty,
      shift: shiftText(shift),
      note: r.note ? `Note: "${r.note}"` : "",
      reason: r.rejection_reason ? `Reason: "${r.rejection_reason}"` : "",
    },
    url: `/app/requests/swap/${swapId}`,
    actorUserId,
  });
}

async function offerFacts(offerId: string) {
  const { data: r } = await db()
    .from("shift_offers")
    .select("entity_id, status, note, branch_id, shifts!shift_offers_shift_fkey(doctor_id, shift_date, start_time, end_time)")
    .eq("id", offerId)
    .maybeSingle();
  if (!r) return null;
  const shift = r.shifts as unknown as { doctor_id: string; shift_date: string; start_time: string | null; end_time: string | null } | null;
  return { entityId: r.entity_id, status: r.status, branchId: r.branch_id, shiftDoctorId: shift?.doctor_id ?? null, note: r.note, shift: shiftText(shift) };
}

/** An open shift was posted: every active Permanent doctor at that branch, other than the one giving it up, hears about it. */
export async function notifyOfferPosted(offerId: string, actorUserId?: string | null): Promise<void> {
  const f = await offerFacts(offerId);
  if (!f || f.status !== "open") return;
  const { data: eligible } = await db()
    .from("doctors")
    .select("id, doctor_branches!inner(branch_id)")
    .eq("entity_id", f.entityId)
    .eq("is_active", true)
    .eq("category_code", "permanent")
    .eq("doctor_branches.branch_id", f.branchId);
  await dispatch({
    entityId: f.entityId,
    event: "offer_posted",
    branchId: f.branchId,
    doctorIds: (eligible ?? []).map((d) => d.id).filter((id) => id !== f.shiftDoctorId),
    vars: { doctor_name: "", shift: f.shift, note: f.note ? `Note: "${f.note}"` : "" },
    url: `/app/requests/offer/${offerId}`,
    actorUserId,
  });
}

/**
 * The first valid claim now waits on an approver to confirm or turn it down.
 * Pass `claimantId` after recording a claim, so a claim that only joined the
 * queue behind the winner doesn't re-announce the same winner.
 */
export async function notifyOfferClaimed(offerId: string, actorUserId?: string | null, claimantId?: string): Promise<void> {
  const f = await offerFacts(offerId);
  if (!f || f.status !== "claimed") return;
  const { data: winner } = await db()
    .from("shift_offer_claims")
    .select("doctor_id, doctors(full_name)")
    .eq("offer_id", offerId)
    .eq("status", "won")
    .maybeSingle();
  if (!winner || (claimantId && winner.doctor_id !== claimantId)) return;
  await dispatch({
    entityId: f.entityId,
    event: "offer_claimed",
    branchId: f.branchId,
    doctorIds: [winner.doctor_id],
    vars: { doctor_name: (winner.doctors as unknown as { full_name: string } | null)?.full_name ?? "A doctor", shift: f.shift },
    url: `/app/requests/offer/${offerId}`,
    actorUserId,
  });
}

/**
 * Tells one claimant whether their claim was confirmed or turned down.
 * `doctorId` must be captured *before* `confirm_offer` runs, because a
 * decline recycles the "won" status onto the next claimant in line.
 */
export async function notifyOfferDecision(offerId: string, doctorId: string, confirmed: boolean, actorUserId?: string | null): Promise<void> {
  const f = await offerFacts(offerId);
  if (!f) return;
  const { data: doctor } = await db().from("doctors").select("full_name").eq("id", doctorId).eq("entity_id", f.entityId).maybeSingle();
  await dispatch({
    entityId: f.entityId,
    event: confirmed ? "offer_confirmed" : "offer_declined",
    branchId: f.branchId,
    doctorIds: [doctorId],
    vars: { doctor_name: doctor?.full_name ?? "", shift: f.shift },
    url: `/app/requests/offer/${offerId}`,
    actorUserId,
  });
}

/** An open shift reached its start with no confirmed claim. Everyone who claimed it hears it was auto-rejected. */
export async function notifyOfferExpired(offerId: string): Promise<void> {
  const f = await offerFacts(offerId);
  if (!f || f.status !== "expired") return;
  const { data: claims } = await db().from("shift_offer_claims").select("doctor_id").eq("offer_id", offerId).neq("status", "withdrawn");
  await dispatch({
    entityId: f.entityId,
    event: "offer_expired",
    branchId: f.branchId,
    doctorIds: (claims ?? []).map((c) => c.doctor_id),
    vars: { doctor_name: "", shift: f.shift },
    url: `/app/requests/offer/${offerId}`,
  });
}

/**
 * Swaps and offers expire lazily (the next time anyone touches them), so
 * nobody would hear about one nobody touched. This sweep, run by the daily
 * cron, marks every overdue one expired exactly as `app.open_swap` /
 * `app.open_offer` would, and sends the auto-rejected notice once — a row
 * already marked expired is never picked up again.
 */
export async function sweepExpiredRequests(): Promise<{ swaps: number; offers: number }> {
  const now = new Date().toISOString();
  const { data: swaps } = await db()
    .from("shift_swap_requests")
    .update({ status: "expired" })
    .in("status", ["pending_counterparty", "pending_approver"])
    .lte("expires_at", now)
    .select("id");
  const { data: offers } = await db()
    .from("shift_offers")
    .update({ status: "expired" })
    .in("status", ["open", "claimed"])
    .lte("expires_at", now)
    .select("id");
  await Promise.all([...(swaps ?? []).map((s) => notifySwapState(s.id)), ...(offers ?? []).map((o) => notifyOfferExpired(o.id))]);
  return { swaps: swaps?.length ?? 0, offers: offers?.length ?? 0 };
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
  /** The shift whose check-in crossed the threshold; marked once the alert is claimed. */
  shiftId: string;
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

  // BUG-18: one alert per doctor, branch and month. Skip if any check-in this
  // month already carried it, then claim this row before sending, so two
  // overlapping saves can't both send.
  const { count: alreadySent } = await supabase
    .from("attendance_records")
    .select("id", { count: "exact", head: true })
    .eq("entity_id", params.entityId)
    .eq("doctor_id", params.doctorId)
    .eq("branch_id", params.branchId)
    .not("late_alert_sent_at", "is", null)
    .gte("work_date", monthStart)
    .lt("work_date", nextMonth.toISOString().slice(0, 10));
  if (alreadySent) return;
  const { data: claimed } = await supabase
    .from("attendance_records")
    .update({ late_alert_sent_at: new Date().toISOString() })
    .eq("shift_id", params.shiftId)
    .eq("entity_id", params.entityId)
    .is("late_alert_sent_at", null)
    .select("id");
  if (!claimed?.length) return;

  await sendEmail({
    to: recipient.email,
    subject: `Late check-in alert — ${branch?.short_name ?? "a branch"}`,
    html: emailShell(
      `Hi ${recipient.full_name.split(" ")[0]}, a late check-in threshold was crossed`,
      `<p><strong>${doctor.full_name}</strong> has now checked in ${threshold}+ minutes late ${occurrences} time${occurrences === 1 ? "" : "s"} this month at ${branch?.short_name ?? "this branch"}.</p>${emailButton(`${APP_URL}/app/timesheets?doctor=${params.doctorId}`, "View attendance")}`,
    ),
  });
}

/**
 * A complaint was just shown to the doctor it is about (Demo audit B-16).
 * Names neither who logged it nor who shared it: the doctor must never learn
 * that (workflow decision, 15 Nov 2026).
 */
export async function notifyFeedbackShared(feedbackId: string, actorUserId?: string | null): Promise<void> {
  const { data: f } = await db()
    .from("doctor_feedback")
    .select("entity_id, doctor_id, branch_id, kind, category, category_other, is_visible_to_doctor")
    .eq("id", feedbackId)
    .maybeSingle();
  if (!f || f.kind !== "complaint" || !f.is_visible_to_doctor) return;
  const category = (f.category === "other" ? f.category_other : f.category)?.replace(/_/g, " ") ?? "new";
  await dispatch({
    entityId: f.entity_id,
    event: "feedback_shared",
    branchId: f.branch_id,
    doctorIds: [f.doctor_id],
    vars: { category },
    url: "/app/feedback/mine",
    actorUserId,
  });
}
