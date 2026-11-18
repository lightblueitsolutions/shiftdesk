import "server-only";

import { PRODUCT_NAME, TAGLINE } from "@/lib/brand";

/** The one HTML shell every ShiftDesk email uses, so a new notification is one function, not a new layout. */
export function emailShell(heading: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f7f8fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f8fa;padding:32px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="background:#1b4f8a;padding:28px 32px;">
                <span style="color:#ffffff;font-size:22px;font-weight:600;">${PRODUCT_NAME}</span>
                <div style="color:#ffffff;opacity:0.85;font-size:13px;margin-top:4px;">${TAGLINE}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;color:#1a1d23;">
                <h1 style="font-size:18px;margin:0 0 16px;">${heading}</h1>
                <div style="font-size:14px;line-height:1.6;color:#4a5263;">${bodyHtml}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 32px;border-top:1px solid #e2e6ed;color:#8490a4;font-size:12px;">
                &copy; ${new Date().getFullYear()} LBE IT Solutions
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

/** A plain button-styled link, for the one call to action each of these emails makes. */
export function emailButton(href: string, label: string): string {
  return `<a href="${href}" style="display:inline-block;margin-top:16px;padding:10px 20px;background:#1b4f8a;color:#ffffff;border-radius:6px;text-decoration:none;font-weight:500;font-size:14px;">${label}</a>`;
}
