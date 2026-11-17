import { CalendarCheck2, HelpCircle, Mail } from "lucide-react";
import type { Metadata } from "next";

import { ContactForm } from "@/components/site/contact-form";
import { CheckList, GridBackdrop, Section, SectionHead } from "@/components/site/ui";
import { SALES_EMAIL, SUPPORT_EMAIL } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Contact Us",
  description: "Book a free ShiftDesk demo or reach our support team.",
};

export default function ContactPage() {
  return (
    <main>
      <section className="relative overflow-hidden px-5 pt-16 sm:px-8 sm:pt-24">
        <GridBackdrop />
        <SectionHead
          className="relative"
          eyebrow="Contact us"
          title={
            <>
              Let’s set up ShiftDesk{" "}
              <span className="bg-gradient-to-r from-[var(--navy)] to-[var(--teal)] bg-clip-text text-transparent">for your clinic</span>
            </>
          }
          sub="Book a free guided demo, or write to us. We’ll show you ShiftDesk on a roster like yours."
        />
      </section>

      <Section className="!pt-14">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.5fr]">
          <div className="flex flex-col gap-5">
            <a href={`mailto:${SALES_EMAIL}`} className="group rounded-[28px] border border-[var(--line)] bg-white p-8 transition-all hover:-translate-y-1 hover:border-[var(--teal)] hover:shadow-[0_30px_60px_-35px_rgba(25,169,157,0.5)]">
              <span className="flex size-12 items-center justify-center rounded-[14px] bg-gradient-to-br from-[var(--navy)] to-[#1d6aa3] text-white">
                <Mail className="size-6" />
              </span>
              <h2 className="mt-5 font-heading text-[20px] font-bold text-[var(--ink)]">Sales and demos</h2>
              <p className="mt-1.5 text-[15px] text-[var(--ink-soft)]">Plans, pricing and a guided demo.</p>
              <p className="mt-4 text-[16px] font-semibold text-[var(--navy)] group-hover:underline">{SALES_EMAIL}</p>
            </a>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="group rounded-[28px] border border-[var(--line)] bg-white p-8 transition-all hover:-translate-y-1 hover:border-[var(--teal)] hover:shadow-[0_30px_60px_-35px_rgba(25,169,157,0.5)]">
              <span className="flex size-12 items-center justify-center rounded-[14px] bg-gradient-to-br from-[#0f8a80] to-[var(--teal)] text-white">
                <HelpCircle className="size-6" />
              </span>
              <h2 className="mt-5 font-heading text-[20px] font-bold text-[var(--ink)]">Support</h2>
              <p className="mt-1.5 text-[15px] text-[var(--ink-soft)]">Already using ShiftDesk? We’re here to help.</p>
              <p className="mt-4 text-[16px] font-semibold text-[var(--navy)] group-hover:underline">{SUPPORT_EMAIL}</p>
            </a>
            <div className="rounded-[28px] bg-gradient-to-br from-[var(--teal-bg)] to-[#e3edf8] p-8">
              <span className="flex items-center gap-2 font-heading text-[16px] font-bold text-[var(--ink)]">
                <CalendarCheck2 className="size-5 text-[var(--teal)]" /> In your demo
              </span>
              <CheckList className="mt-5 !gap-3" items={["Your branches and doctors, set up live", "Shift templates for your rota", "Approvals the way your clinic works", "A plan sized to your team"]} />
            </div>
          </div>
          <div className="rounded-[32px] border border-[var(--line)] bg-white p-7 shadow-[0_40px_80px_-50px_rgba(27,79,138,0.55)] sm:p-11">
            <h2 className="font-heading text-[26px] font-bold text-[var(--ink)]">Request a free demo</h2>
            <p className="mb-8 mt-2 text-[15.5px] text-[var(--ink-soft)]">Tell us a little about your clinic.</p>
            <ContactForm />
          </div>
        </div>
      </Section>
    </main>
  );
}
