"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { SALES_EMAIL } from "@/lib/brand";
import { sendEmail } from "@/lib/email/resend";
import { emailShell } from "@/lib/email/template";
import { createAdminClient } from "@/lib/supabase/admin";

export type ContactState = { ok: boolean; message: string } | null;

const Schema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(120),
  organisation: z.string().trim().min(2, "Please enter your clinic or hospital.").max(160),
  phone: z.string().trim().regex(/^[+\d][\d\s-]{7,16}$/, "Please enter a valid phone number."),
  email: z.string().trim().email("Please enter a valid email."),
  doctors: z.string().trim().max(20).optional(),
  branches: z.string().trim().max(20).optional(),
  message: z.string().trim().max(2000).optional(),
  // A field people never see; bots fill it.
  website: z.string().max(0).optional(),
});

/** Demo requests per IP address per hour (BUG-25). */
const MAX_PER_IP_PER_HOUR = 3;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function submitContact(_: ContactState, form: FormData): Promise<ContactState> {
  const parsed = Schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  if (v.website) return { ok: true, message: "Thank you. We’ll be in touch shortly." };

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  const admin = createAdminClient();

  // BUG-25: the form is public and unauthenticated, so cap it per IP.
  if (ip) {
    const { count } = await admin
      .from("contact_submissions")
      .select("id", { count: "exact", head: true })
      .eq("ip", ip)
      .gte("created_at", new Date(Date.now() - 60 * 60_000).toISOString());
    if ((count ?? 0) >= MAX_PER_IP_PER_HOUR) {
      return { ok: false, message: `We’ve already received a few requests from here. Please email ${SALES_EMAIL}.` };
    }
  }

  // Store the lead before emailing, so an email outage can't lose it.
  const { data: saved, error: saveError } = await admin
    .from("contact_submissions")
    .insert({
      name: v.name,
      organisation: v.organisation,
      phone: v.phone,
      email: v.email,
      doctors: v.doctors || null,
      branches: v.branches || null,
      message: v.message || null,
      ip,
    })
    .select("id")
    .single();

  const rows = [
    ["Name", v.name],
    ["Organisation", v.organisation],
    ["Phone", v.phone],
    ["Email", v.email],
    ["Doctors", v.doctors || "—"],
    ["Branches", v.branches || "—"],
    ["Message", v.message || "—"],
  ]
    .map(([k, val]) => `<tr><td style="padding:6px 12px;color:#5b6475">${k}</td><td style="padding:6px 12px;color:#1a2230">${esc(val)}</td></tr>`)
    .join("");

  // Only the sales inbox is emailed. The old confirmation to the submitter's
  // address let anyone make ShiftDesk email any address (BUG-25); the
  // on-screen message confirms receipt instead.
  const salesRes = await sendEmail({
    to: SALES_EMAIL,
    subject: `Demo request: ${v.organisation}`,
    html: emailShell(
      "A new demo request has been received.",
      `<table style="font-family:sans-serif;font-size:14px;width:100%">${rows}</table>`,
    ),
  });

  if (salesRes.ok && saved) {
    await admin.from("contact_submissions").update({ emailed_at: new Date().toISOString() }).eq("id", saved.id);
  }
  if (!salesRes.ok && saveError) {
    return { ok: false, message: `We couldn’t send this just now. Please email ${SALES_EMAIL}.` };
  }
  return { ok: true, message: "Thank you. Our team will get in touch to set up your demo." };
}
