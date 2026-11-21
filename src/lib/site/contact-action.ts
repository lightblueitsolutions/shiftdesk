"use server";

import { z } from "zod";

import { SALES_EMAIL } from "@/lib/brand";
import { sendEmail } from "@/lib/email/resend";
import { emailShell } from "@/lib/email/template";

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

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function submitContact(_: ContactState, form: FormData): Promise<ContactState> {
  const parsed = Schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." };
  const v = parsed.data;
  if (v.website) return { ok: true, message: "Thank you. We’ll be in touch shortly." };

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

  const [salesRes] = await Promise.all([
    sendEmail({
      to: SALES_EMAIL,
      subject: `Demo request: ${v.organisation}`,
      html: emailShell(
        "A new demo request has been received.",
        `<table style="font-family:sans-serif;font-size:14px;width:100%">${rows}</table>`,
      ),
    }),
    sendEmail({
      to: v.email,
      subject: "Your ShiftDesk demo request",
      html: emailShell(
        "Thank you for requesting a demo.",
        `<p>Hi ${esc(v.name)},</p><p>Thank you for requesting a demo. Our team will reach out to you shortly to get it scheduled.</p>`,
      ),
    }),
  ]);

  if (!salesRes.ok) {
    return { ok: false, message: `We couldn’t send this just now. Please email ${SALES_EMAIL}.` };
  }
  return { ok: true, message: "Thank you. Our team will get in touch to set up your demo." };
}
