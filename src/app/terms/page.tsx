import type { Metadata } from "next";
import Link from "next/link";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SiteFooter } from "@/components/brand/site-footer";
import { COMPANY_NAME, PRODUCT_NAME, SUPPORT_EMAIL } from "@/lib/brand";

export const metadata: Metadata = { title: "Terms & Conditions" };

export default function TermsPage() {
  return (
    <main className="flex flex-1 flex-col items-center gap-10 px-4 py-12">
      <div className="flex w-full max-w-2xl flex-col gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Terms &amp; Conditions</h1>
          <p className="text-sm text-muted-foreground">Last updated 17 November 2026</p>
        </div>

        <div className="flex flex-col gap-6 rounded-xl border bg-card p-6 text-sm leading-relaxed sm:p-8">
          <p>
            {PRODUCT_NAME} is provided by {COMPANY_NAME} to healthcare organisations (&ldquo;Customers&rdquo;) for duty
            rostering, attendance tracking and professional-fee calculation for their doctors and staff. By
            provisioning or using an {PRODUCT_NAME} account, the Customer and its users agree to these terms.
          </p>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">1. Accounts and access</h2>
            <p>
              Accounts are created by the Customer&apos;s administrator; {PRODUCT_NAME} has no public self-signup.
              The Customer is responsible for who it grants access to, for the accuracy of the data it enters, and
              for keeping login credentials confidential. Each Customer&apos;s data is kept isolated from every
              other Customer.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">2. Acceptable use</h2>
            <p>
              The Customer and its users will not use {PRODUCT_NAME} to store data they are not entitled to hold,
              to attempt to access another organisation&apos;s data, or to circumvent the permission and
              approval controls built into the product.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">3. Fee calculations and attendance records</h2>
            <p>
              {PRODUCT_NAME} calculates professional-fee amounts and attendance figures from the schedule,
              check-in/check-out and leave data the Customer and its users enter. These figures are provided to
              support the Customer&apos;s own payroll and compliance processes; the Customer remains responsible
              for statutory filings (including TDS under Section 194J) and for verifying figures before relying
              on them.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">4. Subscription and availability</h2>
            <p>
              Access is provided on a subscription basis under the tier agreed with the Customer (Desk, Ward or
              Campus). {COMPANY_NAME} will make reasonable efforts to keep the service available but does not
              guarantee uninterrupted access, and may suspend an account for non-payment or misuse after
              reasonable notice.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">5. Data and privacy</h2>
            <p>
              What is collected and how it is used is described in the{" "}
              <Link href="/privacy" className="text-primary underline-offset-4 hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">6. Changes and contact</h2>
            <p>
              These terms may be updated from time to time; continued use after an update means the Customer
              accepts the revised terms. Questions go to{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary underline-offset-4 hover:underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>
        </div>
      </div>

      <div className="w-full max-w-3xl">
        <SiteFooter />
      </div>
    </main>
  );
}
