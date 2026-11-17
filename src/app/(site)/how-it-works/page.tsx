import { ArrowRight, Building2, CalendarCheck2, KeyRound, Rocket } from "lucide-react";
import type { Metadata } from "next";

import { PhoneMock } from "@/components/site/mocks/phone";
import { LeaveScreen, RequestsScreen, ScheduleScreen } from "@/components/site/mocks/screens";
import { ProductScreen } from "@/components/site/product-screen";
import { CtaBand, GridBackdrop, Section, SectionHead } from "@/components/site/ui";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "How It Works",
  description: "How ShiftDesk takes a clinic from shift template to payslip: rostering, swaps, leave, check-ins, corrections and fees.",
};

type Lane = { name: string; stages: string[]; tone: "navy" | "teal" | "green" | "amber" | "violet" };

const LANES: Lane[] = [
  { name: "Schedule", stages: ["Template", "Draft", "Published", "Shared on WhatsApp"], tone: "navy" },
  { name: "Swap", stages: ["Requested", "Colleague accepts", "Manager approves", "Roster updated"], tone: "teal" },
  { name: "Leave", stages: ["Applied", "Approver 1", "Approver 2", "Off the roster"], tone: "green" },
  { name: "Check-in", stages: ["Check in", "Rounded", "Late rule applied", "Check out"], tone: "amber" },
  { name: "Correction", stages: ["Submitted", "Approved", "Times replaced", "Re-rounded"], tone: "violet" },
];

const TONE = {
  navy: { box: "border-[#c9d8ec] bg-[#f6f9fd]", label: "text-[var(--navy)]", chip: "border-[#c9d8ec] text-[var(--navy)]" },
  teal: { box: "border-[#bfe3df] bg-[#f3fbfa]", label: "text-[#0f8a80]", chip: "border-[#bfe3df] text-[#0f6d65]" },
  green: { box: "border-[#c4ecd3] bg-[#f4fcf7]", label: "text-[var(--success-ink)]", chip: "border-[#c4ecd3] text-[var(--success-ink)]" },
  amber: { box: "border-[#f2dcb5] bg-[#fffaf1]", label: "text-[var(--amber)]", chip: "border-[#f2dcb5] text-[#8a4708]" },
  violet: { box: "border-[#ddd3f3] bg-[#faf8ff]", label: "text-[#5b3fb0]", chip: "border-[#ddd3f3] text-[#4b3394]" },
};

const STEPS = [
  { icon: CalendarCheck2, title: "Book a demo", body: "Tell us how many doctors and branches you run. We show ShiftDesk on a roster like yours." },
  { icon: Building2, title: "We set it up with you", body: "Branches, doctors, rates, leave policy, approvers and weekly templates, on a guided call." },
  { icon: KeyRound, title: "Doctors get their logins", body: "Each doctor gets a username, sets a password and sees their own shifts straight away." },
  { icon: Rocket, title: "Run the month", body: "Publish the roster, let check-ins and requests flow, and lock the month when fees are final." },
];

export default function HowItWorksPage() {
  return (
    <main>
      <section className="relative overflow-hidden px-5 pt-16 sm:px-8 sm:pt-24">
        <GridBackdrop />
        <SectionHead
          className="relative"
          eyebrow="How it works"
          title={
            <>
              From shift template to payslip,{" "}
              <span className="bg-gradient-to-r from-[var(--navy)] to-[var(--teal)] bg-clip-text text-transparent">one connected flow</span>
            </>
          }
          sub="Every roster, request and check-in moves through clear stages, and each one feeds the next, so the month’s fees add up by themselves."
        />
      </section>

      <Section className="!pt-14">
        <div className="rounded-[32px] border border-[var(--line)] bg-white p-5 shadow-[0_40px_80px_-50px_rgba(27,79,138,0.5)] sm:p-10">
          <div className="mb-8 flex flex-wrap items-center justify-center gap-3">
            <span className="rounded-full bg-gradient-to-r from-[var(--navy)] to-[var(--teal)] px-6 py-3 font-heading text-[16px] font-bold text-white shadow-[0_10px_24px_-10px_rgba(27,79,138,0.6)]">Doctor added</span>
            <ArrowRight className="size-5 text-[var(--ink-soft)]" />
            <span className="rounded-full border-2 border-[var(--line)] px-6 py-3 font-heading text-[16px] font-bold text-[var(--ink)]">Weekly template set</span>
          </div>
          <div className="flex flex-col gap-4">
            {LANES.map((l) => (
              <div key={l.name} className={cn("flex flex-col gap-4 rounded-[22px] border-2 p-5 sm:flex-row sm:items-center sm:gap-6 sm:px-7", TONE[l.tone].box)}>
                <span className={cn("w-32 shrink-0 font-heading text-[20px] font-bold", TONE[l.tone].label)}>{l.name}</span>
                <div className="flex flex-wrap items-center gap-2.5">
                  {l.stages.map((s, i) => (
                    <span key={s} className="flex items-center gap-2.5">
                      <span className={cn("rounded-full border-2 bg-white px-4 py-2 text-[14.5px] font-semibold", TONE[l.tone].chip)}>{s}</span>
                      {i < l.stages.length - 1 ? <ArrowRight className="size-4 text-[var(--ink-soft)]" /> : null}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-center font-heading text-[16px] font-bold text-[var(--navy)] sm:text-[18px]">
            {["Hours worked", "Fee calculated", "TDS deducted", "Month locked", "Payslip with YTD"].map((s, i, a) => (
              <span key={s} className="flex items-center gap-3">
                {s}
                {i < a.length - 1 ? <ArrowRight className="size-4 text-[var(--teal)]" /> : null}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          <ProductScreen size="md"><ScheduleScreen /></ProductScreen>
          <ProductScreen size="md"><RequestsScreen /></ProductScreen>
          <ProductScreen size="md"><LeaveScreen /></ProductScreen>
        </div>
      </Section>

      <Section tint>
        <SectionHead eyebrow="Getting started" title="Live in four steps, with us beside you" />
        <div className="mt-16 grid items-center gap-14 lg:grid-cols-[1.3fr_1fr]">
          <ol className="grid gap-5 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative rounded-[28px] border border-[var(--line)] bg-white p-8 shadow-[0_20px_50px_-40px_rgba(27,79,138,0.5)]">
                <span className="absolute right-7 top-6 font-heading text-[44px] font-bold leading-none text-[var(--teal-bg)]">{i + 1}</span>
                <span className="flex size-12 items-center justify-center rounded-[14px] bg-gradient-to-br from-[var(--navy)] to-[var(--teal)] text-white shadow-[0_10px_20px_-8px_rgba(27,79,138,0.6)]">
                  <s.icon className="size-6" />
                </span>
                <h3 className="mt-6 font-heading text-[20px] font-bold text-[var(--ink)]">{s.title}</h3>
                <p className="mt-2 text-[15.5px] leading-[1.7] text-[var(--ink-soft)]">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="relative mx-auto w-full max-w-[340px]">
            <div aria-hidden="true" className="absolute inset-6 rounded-full bg-gradient-to-br from-[var(--teal)]/25 to-[var(--navy)]/20 blur-3xl" />
            <PhoneMock className="relative" />
          </div>
        </div>
      </Section>

      <div className="pt-12">
        <CtaBand />
      </div>
    </main>
  );
}
