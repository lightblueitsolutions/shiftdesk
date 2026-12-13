import "server-only";

const RESEND_API_URL = "https://api.resend.com/emails";

export type EmailMessage = { to: string; subject: string; html: string };

/**
 * Sends one transactional email through Resend's HTTP API directly — no SDK
 * dependency, so the same call works from a Vercel Edge Function later too.
 *
 * No-ops (with a server log, not a thrown error) when RESEND_API_KEY or
 * EMAIL_FROM isn't set (RESEND_FROM_EMAIL is still read as a fallback while
 * the hosting settings move to the shared LBIT name), which is the state until the Resend
 * integration is installed from the Vercel Marketplace (spec §15). Every
 * notification call site fires unconditionally rather than checking first,
 * and starts sending the moment those env vars are set — no code change
 * needed on that day.
 */
export async function sendEmail(message: EmailMessage): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    console.warn(`[email] Resend is not configured — skipped "${message.subject}" to ${message.to}.`);
    return { ok: false, error: "not_configured" };
  }

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: message.to, subject: message.subject, html: message.html }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(`[email] Resend rejected "${message.subject}" to ${message.to}: ${body}`);
      return { ok: false, error: body };
    }
    return { ok: true };
  } catch (err) {
    console.error(`[email] Could not reach Resend for "${message.subject}" to ${message.to}:`, err);
    return { ok: false, error: String(err) };
  }
}
