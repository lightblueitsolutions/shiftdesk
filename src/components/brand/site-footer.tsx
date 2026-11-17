import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import {
  COMPANY_NAME,
  COMPANY_URL,
  HOMEDESK_URL,
  SALES_EMAIL,
  SUPPORT_EMAIL,
  TAGLINE,
} from "@/lib/brand";

type Column = { heading: string; links: { label: string; href: string }[] };

// ShiftDesk has no public marketing site yet (the root route redirects
// straight to sign-in or the app), so "Quick Links" points only at
// destinations that exist. Swap these in once /about, /pricing etc. land.
const COLUMNS: Column[] = [
  {
    heading: "Quick Links",
    links: [
      { label: "Home", href: "/" },
      { label: "Sign in", href: "/sign-in" },
      { label: "Get access", href: `mailto:${SALES_EMAIL}?subject=ShiftDesk access request` },
      { label: "Contact us", href: `mailto:${SUPPORT_EMAIL}` },
    ],
  },
  {
    heading: "Get in touch",
    links: [
      { label: SALES_EMAIL, href: `mailto:${SALES_EMAIL}` },
      { label: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` },
    ],
  },
  {
    heading: "Other products from Light Blue IT Solutions",
    links: [{ label: "HomeDesk", href: HOMEDESK_URL }],
  },
];

/**
 * The full, HomeDesk-structured footer (Product Blueprint-adjacent, not
 * part of it): brand block, three link columns, bottom bar. Used on
 * sign-in, ShiftDesk's one page that plays the role a homepage would —
 * everywhere else in the app keeps the single-line `LightBlueFooter` so a
 * sitemap doesn't sit under every dashboard screen.
 */
export async function SiteFooter() {
  // The wall-clock year is the only non-static value here. Caching it keeps
  // this footer from forcing every page it sits on (sign-in, terms, privacy)
  // into request-time rendering just to print a copyright line.
  "use cache";
  return (
    <footer className="w-full rounded-xl border bg-card">
      <div className="grid gap-8 px-6 py-8 sm:grid-cols-[1.2fr_1fr_1fr_1fr]">
        <div className="flex flex-col gap-2">
          <ShiftDeskWordmark />
          <p className="max-w-[22ch] text-sm text-muted-foreground">{TAGLINE}</p>
        </div>

        {COLUMNS.map((col) => (
          <div key={col.heading} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold">{col.heading}</h2>
            <ul className="flex flex-col gap-2">
              {col.links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target={link.href.startsWith("http") ? "_blank" : undefined}
                    rel={link.href.startsWith("http") ? "noreferrer" : undefined}
                    className="text-sm text-muted-foreground hover:text-foreground hover:underline"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="flex flex-col items-center gap-2 border-t px-6 py-4 text-center text-xs text-muted-foreground sm:flex-row sm:justify-between sm:text-left">
        <p className="uppercase tracking-wide">
          A product of{" "}
          <a href={COMPANY_URL} target="_blank" rel="noreferrer" className="font-semibold text-foreground/70 hover:text-foreground hover:underline">
            {COMPANY_NAME}
          </a>
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span>© {new Date().getFullYear()} {COMPANY_NAME}. All rights reserved.</span>
          <a href="/terms" className="hover:text-foreground hover:underline">
            Terms &amp; Conditions
          </a>
          <a href="/privacy" className="hover:text-foreground hover:underline">
            Privacy Policy
          </a>
          <span>Made with ♥ in India 🇮🇳</span>
        </div>
      </div>
    </footer>
  );
}
