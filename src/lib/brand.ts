/**
 * Product and company constants fixed by the Light Blue Product Blueprint.
 *
 * They live here rather than inline so the support address and attribution
 * read identically on every page, which is the point of the blueprint's
 * brand-continuity rules.
 */
export const PRODUCT_NAME = "ShiftDesk";
export const TAGLINE = "Every shift. Accounted for.";

export const SUPPORT_EMAIL = "support@shiftdesk.in";
export const SALES_EMAIL = "sales@shiftdesk.in";

export const COMPANY_NAME = "Light Blue IT Solutions";
export const COMPANY_URL = "https://lightblueitsolutions.com";

/** The sibling product this footer's "Other products" column points to. */
export const HOMEDESK_URL = "https://www.homedesk.in";

/** A second sibling product, also listed in the footer's "Other products" column. */
export const QUDESK_URL = "https://qudesk.in";

/** The AI connector link a user pastes into Claude, ChatGPT or another MCP app. Same for every tenant. */
export const MCP_URL = "https://shiftdesk.in/api/mcp";

/** ShiftDesk's own marketing site, linked from the "Other products" cards. */
export const SHIFTDESK_URL = "https://www.shiftdesk.in";

/**
 * Where a link inside a notification email points back to.
 *
 * Vercel sets `VERCEL_URL` to the current deployment's own host, which is
 * right for a preview but wrong for production mail — so production prefers
 * the primary domain and only falls back to `VERCEL_URL` for previews.
 */
export const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ??
  (process.env.VERCEL_ENV === "production"
    ? "https://app.shiftdesk.in"
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");
