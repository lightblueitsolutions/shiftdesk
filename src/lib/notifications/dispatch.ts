import "server-only";

import { APP_URL } from "@/lib/brand";
import { sendEmail } from "@/lib/email/resend";
import { emailButton, emailShell } from "@/lib/email/template";
import { eventDef, type EventKey } from "@/lib/notifications/events";
import { brandVars, renderTemplate } from "@/lib/notifications/templates";
import { sendPush } from "@/lib/push/send";
import { createAdminClient } from "@/lib/supabase/admin";

export type DispatchInput = {
  entityId: string;
  event: EventKey;
  /** The branch the event concerns: picks the branch manager, scopes role audiences, and honours that branch's push switch. */
  branchId: string | null;
  /** Who the "doctor" audience means for this event. */
  doctorIds: string[];
  /**
   * Who the "approvers" audience means. Leave it out to mean every active
   * user designated Approver in the entity, which is how swaps and offers
   * are approved.
   */
  approverUserIds?: string[];
  /** Event-specific placeholder values; the common ones are filled in here. */
  vars: Record<string, string>;
  /** Path inside the app the push and email link to. */
  url: string;
  /** The user whose action fired this; they are not notified about their own action. */
  actorUserId?: string | null;
};

type Recipient = { name: string; userId: string | null; email: string | null; branchId: string | null };

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Plain text with blank-line paragraphs and single-line breaks, as safe HTML. */
export function textToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/**
 * Sends one workflow event to everyone its rule says should get it, by push
 * and/or email, with the entity's own wording.
 *
 * Runs with the service-role client because the caller is often not allowed
 * to read the recipients (a doctor submitting a time correction cannot read
 * the approver's user row). Every query is therefore pinned to `entityId`.
 * Never throws: a notification failing must not undo the action it reports.
 */
export async function dispatch(input: DispatchInput): Promise<void> {
  try {
    await run(input);
  } catch (err) {
    console.error(`Notification ${input.event} failed:`, err);
  }
}

async function run(input: DispatchInput): Promise<void> {
  const def = eventDef(input.event);
  if (!def) return;
  const db = createAdminClient();
  const { entityId } = input;

  const [{ data: entity }, { data: rule }, { data: branch }] = await Promise.all([
    db
      .from("entities")
      .select("legal_name, trade_name, push_notifications_master_enabled, email_notifications_master_enabled")
      .eq("id", entityId)
      .maybeSingle(),
    db.from("notification_rules").select("*").eq("entity_id", entityId).eq("event_key", input.event).maybeSingle(),
    input.branchId
      ? db.from("branches").select("short_name, branch_manager_user_id").eq("id", input.branchId).eq("entity_id", entityId).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!entity) return;

  const pushOn = (rule?.push_enabled ?? true) && entity.push_notifications_master_enabled;
  const emailOn = (rule?.email_enabled ?? true) && entity.email_notifications_master_enabled;
  if (!pushOn && !emailOn) return;

  const audiences = rule?.audiences ?? def.audiences;
  const recipients = await resolveRecipients(db, input, audiences, branch?.branch_manager_user_id ?? null);
  if (recipients.size === 0) return;

  const title = rule?.push_title ?? def.push.title;
  const body = rule?.push_body ?? def.push.body;
  const subject = rule?.email_subject ?? def.email.subject;
  const emailBody = rule?.email_body ?? def.email.body;
  const base = { ...input.vars, ...brandVars(entity.trade_name || entity.legal_name), branch_name: branch?.short_name ?? input.vars.branch_name ?? "" };

  const tasks: Promise<unknown>[] = [];
  for (const r of recipients.values()) {
    const vars = { ...base, recipient_name: r.name.split(" ")[0] };
    if (pushOn && r.userId) {
      tasks.push(
        sendPush(entityId, r.userId, { title: renderTemplate(title, vars), body: renderTemplate(body, vars), url: input.url }, input.branchId ?? r.branchId),
      );
    }
    if (emailOn && r.email) {
      const renderedSubject = renderTemplate(subject, vars);
      tasks.push(
        sendEmail({
          to: r.email,
          subject: renderedSubject,
          html: emailShell(escapeHtml(renderedSubject), `${textToHtml(renderTemplate(emailBody, vars))}${emailButton(`${APP_URL}${input.url}`, "Open in ShiftDesk")}`),
        }),
      );
    }
  }
  await Promise.allSettled(tasks);
}

async function resolveRecipients(
  db: ReturnType<typeof createAdminClient>,
  input: DispatchInput,
  audiences: string[],
  branchManagerId: string | null,
): Promise<Map<string, Recipient>> {
  const { entityId } = input;
  const out = new Map<string, Recipient>();
  const userIds = new Set<string>();
  const roleIds = audiences.filter((a) => a.startsWith("role:")).map((a) => a.slice(5));

  if (audiences.includes("doctor") && input.doctorIds.length) {
    const { data: doctors } = await db
      .from("doctors")
      .select("id, full_name, email, user_id, home_branch_id")
      .eq("entity_id", entityId)
      .in("id", [...new Set(input.doctorIds)]);
    for (const d of doctors ?? []) {
      out.set(d.user_id ? `u:${d.user_id}` : `d:${d.id}`, { name: d.full_name, userId: d.user_id, email: d.email, branchId: d.home_branch_id });
    }
  }

  if (audiences.includes("approvers")) {
    if (input.approverUserIds) for (const id of input.approverUserIds) userIds.add(id);
    else {
      const { data } = await db.from("users").select("id").eq("entity_id", entityId).eq("is_active", true).eq("is_approver", true);
      for (const u of data ?? []) userIds.add(u.id);
    }
  }
  if (audiences.includes("branch_manager") && branchManagerId) userIds.add(branchManagerId);
  if (audiences.includes("admins")) {
    const { data } = await db.from("users").select("id").eq("entity_id", entityId).eq("is_active", true).eq("is_entity_admin", true);
    for (const u of data ?? []) userIds.add(u.id);
  }
  if (roleIds.length) {
    const { data } = await db.from("users").select("id, is_entity_admin").eq("entity_id", entityId).eq("is_active", true).in("role_id", roleIds);
    let atBranch: Set<string> | null = null;
    if (input.branchId && data?.length) {
      const { data: links } = await db
        .from("user_branches")
        .select("user_id")
        .eq("entity_id", entityId)
        .eq("branch_id", input.branchId)
        .in("user_id", data.map((u) => u.id));
      atBranch = new Set((links ?? []).map((l) => l.user_id));
    }
    // A role member hears about a branch's events only if assigned to that branch, or entity-wide.
    for (const u of data ?? []) if (!atBranch || atBranch.has(u.id) || u.is_entity_admin) userIds.add(u.id);
  }

  const missing = [...userIds].filter((id) => !out.has(`u:${id}`));
  if (missing.length) {
    const { data: users } = await db.from("users").select("id, full_name, email, is_active").eq("entity_id", entityId).in("id", missing);
    for (const u of users ?? []) {
      if (u.is_active) out.set(`u:${u.id}`, { name: u.full_name, userId: u.id, email: u.email, branchId: null });
    }
  }

  if (input.actorUserId) out.delete(`u:${input.actorUserId}`);
  return out;
}

/** The named approver(s) at the current stage of a leave or regularisation request; undefined means "every Approver". */
export async function stageApprovers(
  entityId: string,
  doctorId: string,
  kind: "leave" | "regularisation",
  stage: "first" | "second",
): Promise<string[] | undefined> {
  const db = createAdminClient();
  const { data: doctor } = await db.from("doctors").select("home_branch_id").eq("id", doctorId).eq("entity_id", entityId).maybeSingle();
  if (!doctor?.home_branch_id) return undefined;
  const { data: rule } = await db
    .from("branch_approval_rules")
    .select("first_approver_user_id, second_approver_user_id")
    .eq("entity_id", entityId)
    .eq("branch_id", doctor.home_branch_id)
    .eq("kind", kind)
    .maybeSingle();
  if (!rule) return undefined;
  const id = stage === "first" ? rule.first_approver_user_id : rule.second_approver_user_id;
  return id ? [id] : [];
}
