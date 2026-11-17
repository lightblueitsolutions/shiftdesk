import type { Metadata } from "next";

import { PricingPlans } from "@/components/site/pricing-plans";
import { CtaBand, GridBackdrop, Section, SectionHead } from "@/components/site/ui";

export const metadata: Metadata = {
  title: "Pricing",
  description: "ShiftDesk plans from ₹1,200 a month for up to 4 doctors at one branch. Save 20% with yearly billing.",
};

const FAQ = [
  ["What counts as a doctor?", "Every doctor you roster, Permanent or On-Call, counts towards your plan. Staff logins such as HR assistants, reception and approvers are not counted."],
  ["Can I change plans later?", "Yes. Move up a plan whenever you add doctors or branches; your data, templates and roles stay exactly where they are."],
  ["Is onboarding included?", "Yes. We set up your branches, doctors and shift templates with you on a guided call, on every plan."],
  ["Do you need any hardware?", "No. ShiftDesk runs in the browser on any computer or phone. Doctors check in from their own phone, or at the reception counter."],
  ["How is my clinic’s data kept apart?", "Every record carries your organisation, and the database itself refuses to show it to anyone outside it. Users only see the branches they are assigned to."],
  ["What does Custom include?", "Unlimited doctors and branches, guided data migration and billing terms that suit a larger group. Talk to us and we’ll size it with you."],
];

export default function PricingPage() {
  return (
    <main>
      <section className="relative overflow-hidden px-5 pt-16 sm:px-8 sm:pt-24">
        <GridBackdrop />
        <SectionHead
          className="relative"
          eyebrow="Pricing"
          title={
            <>
              Simple plans that grow{" "}
              <span className="bg-gradient-to-r from-[var(--navy)] to-[var(--teal)] bg-clip-text text-transparent">with your clinic</span>
            </>
          }
          sub="Start at ₹1,200 a month for up to four doctors at one branch. Every plan includes onboarding, updates and support."
        />
      </section>
      <Section className="!pt-12">
        <PricingPlans />
      </Section>

      <Section tint>
        <SectionHead eyebrow="Questions" title="Before you choose" />
        <div className="mx-auto mt-14 grid max-w-[1000px] gap-5 md:grid-cols-2">
          {FAQ.map(([q, a]) => (
            <div key={q} className="rounded-[24px] border border-[var(--line)] bg-white p-7">
              <h3 className="font-heading text-[18px] font-bold text-[var(--ink)]">{q}</h3>
              <p className="mt-2.5 text-[15.5px] leading-[1.7] text-[var(--ink-soft)]">{a}</p>
            </div>
          ))}
        </div>
      </Section>
      <div className="pt-12">
        <CtaBand title="Not sure which plan fits?" sub="Tell us how many doctors and branches you run, and we’ll recommend a plan and set it up with you." />
      </div>
    </main>
  );
}
