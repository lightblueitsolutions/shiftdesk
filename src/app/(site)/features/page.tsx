import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ModuleIcon } from "@/components/site/module-icon";
import { CtaBand, GridBackdrop, Section, SectionHead } from "@/components/site/ui";
import { MODULES } from "@/lib/site/content";

export const metadata: Metadata = {
  title: "Features",
  description: "Every ShiftDesk module and feature: doctors, schedule, swaps, timesheets, leave, wage and fee, reports and admin.",
};

export default function FeaturesPage() {
  const total = MODULES.reduce((n, m) => n + m.features.length, 0);
  return (
    <main>
      <section className="relative overflow-hidden px-5 pb-6 pt-16 sm:px-8 sm:pt-24">
        <GridBackdrop />
        <SectionHead
          className="relative"
          eyebrow="Features"
          title={
            <>
              {MODULES.length} modules. {total} features.{" "}
              <span className="bg-gradient-to-r from-[var(--navy)] to-[var(--teal)] bg-clip-text text-transparent">One roster.</span>
            </>
          }
          sub="Everything a clinic needs to run doctor duty, from the first shift template to the last payslip. Pick a module to see how each feature works."
        />
      </section>

      <Section className="!pt-14">
        <div className="grid gap-6 md:grid-cols-2">
          {MODULES.map((m) => (
            <Link
              key={m.slug}
              href={`/features/${m.slug}`}
              className="group flex flex-col rounded-[28px] border border-[var(--line)] bg-white p-8 transition-all duration-300 hover:-translate-y-1 hover:border-[#bfe3df] hover:shadow-[0_30px_60px_-30px_rgba(25,169,157,0.45)] sm:p-10"
            >
              <div className="flex items-center gap-4">
                <ModuleIcon icon={m.icon} size="lg" />
                <div>
                  <h2 className="font-heading text-[22px] font-bold text-[var(--ink)]">{m.name}</h2>
                  <p className="text-[14.5px] text-[var(--ink-soft)]">{m.tagline}</p>
                </div>
              </div>
              <ul className="mt-7 grid flex-1 gap-3 border-t border-[var(--line)] pt-7 sm:grid-cols-2">
                {m.features.map((f) => (
                  <li key={f.slug} className="flex items-start gap-2.5 text-[15px] text-[var(--ink)]">
                    <Check className="mt-0.5 size-4 shrink-0 text-[var(--teal)]" strokeWidth={3} />
                    {f.name}
                  </li>
                ))}
              </ul>
              <span className="mt-7 inline-flex items-center gap-2 text-[15px] font-semibold text-[var(--navy)]">
                See how it works <ArrowRight className="size-4 text-[var(--teal)] transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </Section>
      <CtaBand />
    </main>
  );
}
