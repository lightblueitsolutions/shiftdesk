import { HelpCircle, Mail } from "lucide-react";
import { Poppins } from "next/font/google";
import Link from "next/link";

import { CopyrightMark } from "@/components/brand/copyright-mark";
import { HomeDeskMark } from "@/components/brand/homedesk-logo";
import { QuDeskMark } from "@/components/brand/qudesk-logo";
import { ShiftDeskWordmark } from "@/components/brand/shiftdesk-logo";
import { HOMEDESK_URL, QUDESK_URL, SALES_EMAIL, SUPPORT_EMAIL } from "@/lib/brand";

/** Matches the type on the QuDesk wordmark Ibrahim shared — used for that one word only. */
const qudeskFont = Poppins({ subsets: ["latin"], weight: ["700"] });

const QUICK_LINKS = [
  { label: "Home", href: "/" },
  { label: "Features", href: "/features" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Pricing", href: "/pricing" },
  { label: "About Us", href: "/about" },
  { label: "Contact Us", href: "/contact" },
  { label: "Login", href: "/sign-in" },
];

/**
 * The public site's footer, laid out as HomeDesk's: brand, quick links, how
 * to reach us and the sibling product, then the company line. It sits on a
 * pale navy-to-teal wash rather than HomeDesk's dark navy, because the
 * ShiftDesk wordmark is navy and may not be recoloured.
 */
export async function SiteFooter() {
  // Caching keeps the copyright year from forcing every page into
  // request-time rendering.
  "use cache";
  return (
    <footer className="relative overflow-hidden border-t border-[var(--line)] bg-gradient-to-b from-[#f4f8fc] to-[#e8f5f3]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 size-[420px] rounded-full bg-[var(--teal)]/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -left-40 size-[420px] rounded-full bg-[var(--navy)]/10 blur-3xl" />

      <div className="relative mx-auto grid max-w-[1240px] gap-12 px-5 pb-12 pt-16 sm:px-8 md:grid-cols-[1.4fr_1fr_1.3fr]">
        <div className="flex flex-col gap-5">
          <ShiftDeskWordmark />
          <p className="max-w-[38ch] text-[15px] leading-relaxed text-[var(--ink-soft)]">
            Duty rostering, attendance, leave and doctor fee calculation for clinics, hospitals and medical groups. Every shift. Accounted for.
          </p>
        </div>

        <div>
          <h2 className="mb-5 font-heading text-[12px] font-bold uppercase tracking-[0.16em] text-[var(--ink-soft)]">Quick Links</h2>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-1">
            {QUICK_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[15px] font-medium text-[var(--ink)] transition-colors hover:text-[var(--navy)]">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="mb-5 font-heading text-[12px] font-bold uppercase tracking-[0.16em] text-[var(--ink-soft)]">Get in Touch</h2>
          <ul className="flex flex-col gap-3.5">
            <li>
              <a href={`mailto:${SALES_EMAIL}`} className="inline-flex items-center gap-3 text-[15px] font-medium text-[var(--ink)] hover:text-[var(--navy)]">
                <Mail className="size-[18px] text-[var(--teal)]" /> {SALES_EMAIL}
              </a>
            </li>
            <li>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center gap-3 text-[15px] font-medium text-[var(--ink)] hover:text-[var(--navy)]">
                <HelpCircle className="size-[18px] text-[var(--teal)]" /> {SUPPORT_EMAIL}
              </a>
            </li>
          </ul>
          <div className="my-7 h-px bg-[var(--line)]" />
          <h2 className="mb-4 font-heading text-[12px] font-bold uppercase tracking-[0.16em] text-[var(--ink-soft)]">Other products from us</h2>
          <div className="flex flex-col gap-3">
            <a href={HOMEDESK_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[15px] font-semibold text-[var(--ink)] hover:text-[var(--navy)]">
              <HomeDeskMark className="size-5 rounded-[6px]" />
              HomeDesk
            </a>
            <a href={QUDESK_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[15px] text-[var(--ink)] hover:text-[var(--navy)]">
              <QuDeskMark className="size-5 rounded-[6px]" />
              <span className={qudeskFont.className}>Qdesk</span>
            </a>
          </div>
        </div>
      </div>

      <div className="relative mx-auto max-w-[1240px] px-5 sm:px-8">
        <div className="grid gap-4 border-t border-[#d6e0ea] py-7 text-[14px] text-[var(--ink-soft)] md:grid-cols-3 md:items-end">
          <div className="flex flex-col gap-1.5">
            <span><CopyrightMark /> {new Date().getFullYear()} LBE IT Solutions. All rights reserved.</span>
          </div>
          <div className="flex items-center gap-3 md:justify-center">
            <Link href="/terms" className="hover:text-[var(--ink)]">
              Terms &amp; Conditions
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/privacy" className="hover:text-[var(--ink)]">
              Privacy Policy
            </Link>
          </div>
          <div className="md:text-right">
            Made with <span className="text-[var(--red)]">♥</span> in India 🇮🇳
          </div>
        </div>
      </div>
    </footer>
  );
}
