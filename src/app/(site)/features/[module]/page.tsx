import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ModuleIcon } from "@/components/site/module-icon";
import { ModuleVisual } from "@/components/site/module-visual";
import { CtaBand, Eyebrow, GridBackdrop, PrimaryButton, Section, SecondaryButton } from "@/components/site/ui";
import { MODULES, PLANS, findModule } from "@/lib/site/content";

// Every module page is prerendered from generateStaticParams, so the only
// cost of awaiting params is an unknown slug, which 404s anyway.
export const instant = false;

export function generateStaticParams() {
  return MODULES.map((m) => ({ module: m.slug }));
}

export async function generateMetadata({ params }: PageProps<"/features/[module]">): Promise<Metadata> {
  const mod = findModule((await params).module);
  return mod ? { title: `${mod.name} features`, description: mod.description } : {};
}

const planName = (tier: string) => PLANS.find((p) => p.tier === tier)?.name ?? tier;

export default async function ModulePage({ params }: PageProps<"/features/[module]">) {
  const mod = findModule((await params).module);
  if (!mod) notFound();
  const i = MODULES.indexOf(mod);
  const prev = MODULES[(i - 1 + MODULES.length) % MODULES.length];
  const next = MODULES[(i + 1) % MODULES.length];

  return (
    <main>
      <section className="relative overflow-hidden px-5 pb-16 pt-14 sm:px-8 sm:pt-20">
        <GridBackdrop />
        <div className="relative mx-auto grid max-w-[1240px] items-center gap-14 lg:grid-cols-[1fr_1.15fr]">
          <div className="flex flex-col gap-6">
            <Link href="/features" className="inline-flex items-center gap-1.5 self-start text-[14px] font-semibold text-[var(--ink-soft)] hover:text-[var(--navy)]">
              <ArrowLeft className="size-4" /> All features
            </Link>
            <div className="flex items-center gap-4">
              <ModuleIcon icon={mod.icon} size="lg" />
              <Eyebrow>{mod.name}</Eyebrow>
            </div>
            <h1 className="text-balance font-heading text-[38px] font-bold leading-[1.08] tracking-[-0.03em] text-[var(--ink)] sm:text-[54px]">{mod.tagline}</h1>
            <p className="text-[17px] leading-[1.75] text-[var(--ink-soft)] sm:text-[19px]">{mod.description}</p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <PrimaryButton href="/contact">Get a Free Demo</PrimaryButton>
              <SecondaryButton href="/pricing">See pricing</SecondaryButton>
            </div>
          </div>
          <ModuleVisual slug={mod.slug} />
        </div>
      </section>

      <Section tint>
        <div className="mx-auto mb-14 max-w-[760px] text-center">
          <Eyebrow>How each feature works</Eyebrow>
          <h2 className="mt-4 text-balance font-heading text-[30px] font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-[40px]">
            {mod.features.length} features in {mod.name}
          </h2>
        </div>
        <div className="grid gap-6 md:grid-cols-2">
          {mod.features.map((f, n) => (
            <article
              key={f.slug}
              id={f.slug}
              className="flex scroll-mt-28 flex-col rounded-[28px] border border-[var(--line)] bg-white p-8 shadow-[0_20px_50px_-40px_rgba(27,79,138,0.5)] transition-shadow target:border-[var(--teal)] target:shadow-[0_0_0_4px_rgba(25,169,157,0.15),0_30px_60px_-30px_rgba(25,169,157,0.5)] sm:p-10"
            >
              <div className="flex items-start justify-between gap-4">
                <span className="bg-gradient-to-br from-[var(--teal)] to-[var(--green)] bg-clip-text font-heading text-[40px] font-bold leading-none text-transparent">{String(n + 1).padStart(2, "0")}</span>
                <span className="rounded-full bg-[#e8eef7] px-3 py-1 text-[12.5px] font-semibold text-[var(--navy)]">From {planName(f.plan)}</span>
              </div>
              <h3 className="mt-5 font-heading text-[23px] font-bold text-[var(--ink)]">{f.name}</h3>
              <p className="mt-2 text-[16px] leading-relaxed text-[var(--ink-soft)]">{f.summary}</p>
              <ol className="mt-7 flex flex-col gap-4 border-t border-[var(--line)] pt-7">
                {f.steps.map((s, k) => (
                  <li key={s} className="flex gap-4 text-[15.5px] leading-relaxed text-[var(--ink)]">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--teal-bg)] font-heading text-[13px] font-bold text-[#0f6d65]">{k + 1}</span>
                    <span className="pt-0.5">{s}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>

        <div className="mt-16 grid gap-4 sm:grid-cols-2">
          <Link href={`/features/${prev.slug}`} className="group flex items-center gap-4 rounded-[22px] border border-[var(--line)] bg-white p-5 transition-all hover:border-[var(--teal)]">
            <ArrowLeft className="size-5 text-[var(--teal)] transition-transform group-hover:-translate-x-1" />
            <ModuleIcon icon={prev.icon} size="sm" />
            <span>
              <span className="block text-[13px] text-[var(--ink-soft)]">Previous</span>
              <span className="font-heading text-[16px] font-bold text-[var(--ink)]">{prev.name}</span>
            </span>
          </Link>
          <Link href={`/features/${next.slug}`} className="group flex items-center justify-end gap-4 rounded-[22px] border border-[var(--line)] bg-white p-5 text-right transition-all hover:border-[var(--teal)]">
            <span>
              <span className="block text-[13px] text-[var(--ink-soft)]">Next</span>
              <span className="font-heading text-[16px] font-bold text-[var(--ink)]">{next.name}</span>
            </span>
            <ModuleIcon icon={next.icon} size="sm" />
            <ArrowRight className="size-5 text-[var(--teal)] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </Section>

      <div className="pt-12">
        <CtaBand />
      </div>
    </main>
  );
}
