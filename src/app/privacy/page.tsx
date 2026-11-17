import type { Metadata } from "next";

import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { SiteFooter } from "@/components/brand/site-footer";
import { COMPANY_NAME, PRODUCT_NAME, SUPPORT_EMAIL } from "@/lib/brand";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <main className="flex flex-1 flex-col items-center gap-10 px-4 py-12">
      <div className="flex w-full max-w-2xl flex-col gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <ShiftDeskMark className="size-10" />
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground">Last updated 17 November 2026</p>
        </div>

        <div className="flex flex-col gap-6 rounded-xl border bg-card p-6 text-sm leading-relaxed sm:p-8">
          <p>
            {PRODUCT_NAME} is a workforce-management product: it holds information about the doctors and staff
            of the healthcare organisations (&ldquo;Customers&rdquo;) that use it, not about Customers&apos; patients.
            {COMPANY_NAME} does not collect or process patient data through {PRODUCT_NAME}.
          </p>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">What is collected</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Name, mobile number, and medical council registration details for doctors</li>
              <li>Email address, where the Customer chooses to record one</li>
              <li>Shift schedules, check-in/check-out times, and leave and swap/offer requests</li>
              <li>
                Device GPS location at the moment of a self check-in, used only to confirm the user was within the
                branch&apos;s permitted radius; it is not tracked at any other time
              </li>
              <li>Hourly rate and fee-calculation figures needed to produce fee reports</li>
              <li>Basic account and sign-in activity, for security and the audit trail every change is logged to</li>
            </ul>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">Why it is collected</h2>
            <p>
              Solely to run the features the Customer&apos;s users rely on: building the roster, recording
              attendance, calculating professional fees, approving leave and shift changes, and giving each
              Customer a record of what changed in their own account and when.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">Who it is shared with</h2>
            <p>
              Data stays within the Customer&apos;s own account, isolated from every other Customer on the
              platform. It is not sold, and is not shared outside the Customer&apos;s organisation except with
              the infrastructure providers that run the service (currently Supabase for data storage and Vercel
              for hosting), who process it only to operate {PRODUCT_NAME} on {COMPANY_NAME}&apos;s instruction.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">How long it is kept</h2>
            <p>
              For as long as the Customer&apos;s account is active, plus a reasonable period after cancellation
              in case the Customer needs to recover records, after which it is deleted on request.
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">Access and correction</h2>
            <p>
              A doctor or staff member who wants to see, correct or have their information removed should
              contact their organisation&apos;s {PRODUCT_NAME} administrator, who can act on this directly, or
              write to{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="text-primary underline-offset-4 hover:underline">
                {SUPPORT_EMAIL}
              </a>
              .
            </p>
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-foreground">Changes</h2>
            <p>This policy may be updated from time to time; the date above shows when it last changed.</p>
          </section>
        </div>
      </div>

      <div className="w-full max-w-3xl">
        <SiteFooter />
      </div>
    </main>
  );
}
