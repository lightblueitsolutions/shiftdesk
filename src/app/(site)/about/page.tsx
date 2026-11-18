import { ArrowUpRight, Building2, HeartPulse, Lock, Scale, Smartphone, Users } from "lucide-react";
import type { Metadata } from "next";

import { HomeDeskMark } from "@/components/brand/homedesk-logo";
import { ShiftDeskMark } from "@/components/brand/shiftdesk-logo";
import { PhoneMock } from "@/components/site/mocks/phone";
import { CtaBand, Eyebrow, GridBackdrop, Section, SectionHead } from "@/components/site/ui";
import { COMPANY_NAME, COMPANY_URL, HOMEDESK_URL, SHIFTDESK_URL } from "@/lib/brand";

const PRODUCTS = [
  {
    mark: ShiftDeskMark,
    name: "ShiftDesk",
    body: "Doctor rostering, attendance, leave and fee calculation for clinics and hospitals.",
    url: SHIFTDESK_URL,
    label: "shiftdesk.in",
  },
  {
    mark: HomeDeskMark,
    name: "HomeDesk",
    body: "Order management for pharmacies, clinics, labs and home-care teams.",
    url: HOMEDESK_URL,
    label: "homedesk.in",
  },
];

export const metadata: Metadata = {
  title: "About Us",
  description: "ShiftDesk is built by Light Blue IT Solutions for clinics and hospitals that roster and pay doctors by the hour.",
};

const VALUES = [
  { icon: Scale, title: "Fair to doctors", body: "Pay follows real hours and the same rules every day. Doctors see their own records, so nothing is a surprise at month end." },
  { icon: Building2, title: "Built for many branches", body: "Branch is part of every screen and every record, so the second branch works exactly like the first." },
  { icon: Lock, title: "Private by default", body: "Each organisation’s data is separated in the database. Complaints stay hidden from doctors unless a manager chooses to share one." },
  { icon: Smartphone, title: "Phone first for doctors", body: "Doctors check in, apply for leave and swap shifts from their own phone, without installing anything." },
  { icon: Users, title: "Simple for the front desk", body: "Every task is a plain screen that a new receptionist or HR assistant can follow from day one." },
  { icon: HeartPulse, title: "Made in a real clinic", body: "Every workflow was shaped at a working clinic before it was offered to anyone else." },
];

export default function AboutPage() {
  return (
    <main>
      <section className="relative overflow-hidden px-5 pt-16 sm:px-8 sm:pt-24">
        <GridBackdrop />
        <SectionHead
          className="relative"
          eyebrow="About us"
          title={
            <>
              We build software for the people{" "}
              <span className="bg-gradient-to-r from-[var(--navy)] to-[var(--teal)] bg-clip-text text-transparent">who keep clinics running</span>
            </>
          }
          sub="ShiftDesk is made by Light Blue IT Solutions, a team that builds operations software for healthcare businesses in India."
        />
      </section>

      <Section>
        <div className="grid items-center gap-16 lg:grid-cols-[1.2fr_1fr]">
          <div className="flex flex-col gap-6">
            <Eyebrow>Our story</Eyebrow>
            <h2 className="font-heading text-[30px] font-bold leading-tight tracking-[-0.02em] text-[var(--ink)] sm:text-[40px]">It started with a duty register and a WhatsApp group</h2>
            <div className="flex flex-col gap-5 text-[17px] leading-[1.8] text-[var(--ink-soft)]">
              <p>
                In most clinics, the doctors’ roster lives in a spreadsheet, swaps happen in a WhatsApp group, check-in times are written in a register, and at month end someone adds it all up by hand to work out each doctor’s fee.
              </p>
              <p>
                It works until the clinic opens a second branch, or the owner can’t be on site every day. Then nobody is quite sure who covered which shift, whether a late was waived, or why a doctor’s fee doesn’t match their own count.
              </p>
              <p>
                We built ShiftDesk to replace that with one connected flow, from shift template to payslip, and ran it first at Al Shifa MediCare Centre in Kerala before offering it to other clinics.
              </p>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[330px]">
            <div aria-hidden="true" className="absolute inset-6 rounded-full bg-gradient-to-br from-[var(--teal)]/25 to-[var(--navy)]/20 blur-3xl" />
            <PhoneMock className="relative" />
          </div>
        </div>
      </Section>

      <Section tint>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-[32px] bg-gradient-to-br from-[var(--navy)] to-[#1d6aa3] p-10 text-white shadow-[0_40px_80px_-40px_rgba(27,79,138,0.8)]">
            <p className="font-heading text-[13px] font-bold uppercase tracking-[0.2em] text-white/70">Mission</p>
            <p className="mt-5 font-heading text-[26px] font-bold leading-snug sm:text-[30px]">Every shift worked by every doctor, recorded fairly and paid correctly, at every branch.</p>
          </div>
          <div className="rounded-[32px] bg-gradient-to-br from-[#0f8a80] to-[var(--teal)] p-10 text-white shadow-[0_40px_80px_-40px_rgba(25,169,157,0.8)]">
            <p className="font-heading text-[13px] font-bold uppercase tracking-[0.2em] text-white/70">Vision</p>
            <p className="mt-5 font-heading text-[26px] font-bold leading-snug sm:text-[30px]">Clinic groups that run as smoothly from a phone as they do from the front desk.</p>
          </div>
        </div>
      </Section>

      <Section>
        <SectionHead eyebrow="What we believe" title="The principles behind every screen" />
        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {VALUES.map((v) => (
            <div key={v.title} className="rounded-[28px] border border-[var(--line)] bg-white p-8 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_30px_60px_-35px_rgba(25,169,157,0.5)]">
              <span className="flex size-12 items-center justify-center rounded-[14px] bg-gradient-to-br from-[var(--teal-bg)] to-[#dceaf7] text-[var(--navy)]">
                <v.icon className="size-6" />
              </span>
              <h3 className="mt-6 font-heading text-[20px] font-bold text-[var(--ink)]">{v.title}</h3>
              <p className="mt-2.5 text-[15.5px] leading-[1.7] text-[var(--ink-soft)]">{v.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section tint>
        <div className="flex flex-col gap-5 text-center">
          <Eyebrow className="mx-auto">The company</Eyebrow>
          <h2 className="font-heading text-[30px] font-bold leading-tight tracking-[-0.02em] text-[var(--ink)] sm:text-[40px]">{COMPANY_NAME}</h2>
          <p className="mx-auto max-w-[62ch] text-[17px] leading-[1.8] text-[var(--ink-soft)]">
            We design and build software products for healthcare and service businesses, with one rule: if a process can’t be followed by a new team member on their first day, it isn’t finished.
          </p>
          <a href={COMPANY_URL} target="_blank" rel="noreferrer" className="mx-auto text-[16px] font-semibold text-[var(--navy)] hover:underline">
            lightblueitsolutions.com
          </a>
        </div>
      </Section>

      <Section>
        <SectionHead eyebrow="What else we make" title="Other products from us" />
        <div className="mt-12 grid gap-6 sm:grid-cols-2">
          {PRODUCTS.map((p) => (
            <div key={p.name} className="rounded-[28px] border border-[var(--line)] bg-white p-8 shadow-[0_30px_60px_-45px_rgba(27,79,138,0.5)]">
              <p.mark className="size-14 rounded-[16px]" />
              <p className="mt-6 font-heading text-[22px] font-bold text-[var(--ink)]">{p.name}</p>
              <p className="mt-2.5 text-[15.5px] leading-relaxed text-[var(--ink-soft)]">{p.body}</p>
              <a
                href={p.url}
                target="_blank"
                rel="noreferrer"
                className="mt-5 inline-flex items-center gap-1 text-[15px] font-semibold text-[var(--teal)] hover:text-[var(--navy)]"
              >
                {p.label} <ArrowUpRight className="size-4" />
              </a>
            </div>
          ))}
        </div>
      </Section>

      <div className="pt-4">
        <CtaBand />
      </div>
    </main>
  );
}
