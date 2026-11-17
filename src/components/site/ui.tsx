import { ArrowRight, Check, Mail, Play } from "lucide-react";
import Link from "next/link";

import { SALES_EMAIL } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("font-heading text-[13px] font-bold uppercase tracking-[0.2em] text-[var(--teal)]", className)}>{children}</p>;
}

export function SectionHead({ eyebrow, title, sub, className }: { eyebrow: string; title: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto flex max-w-[760px] flex-col items-center gap-4 text-center", className)}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="text-balance font-heading text-[32px] font-bold leading-[1.12] tracking-[-0.02em] text-[var(--ink)] sm:text-[44px]">{title}</h2>
      {sub ? <p className="text-pretty text-[17px] leading-[1.7] text-[var(--ink-soft)] sm:text-[18px]">{sub}</p> : null}
    </div>
  );
}

export function Section({ children, className, tint = false, id }: { children: React.ReactNode; className?: string; tint?: boolean; id?: string }) {
  return (
    <section id={id} className={cn("relative scroll-mt-24 px-5 py-20 sm:px-8 sm:py-28", tint && "bg-gradient-to-b from-[#f7fbfd] via-[#f3f9f9] to-white", className)}>
      <div className="mx-auto max-w-[1240px]">{children}</div>
    </section>
  );
}

export function PrimaryButton({ href, children, className, icon = "play" }: { href: string; children: React.ReactNode; className?: string; icon?: "play" | "arrow" | "none" }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[var(--navy)] via-[#1d6aa3] to-[var(--teal)] px-8 text-[16px] font-bold text-white shadow-[0_14px_30px_-10px_rgba(27,79,138,0.55)] transition-all hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-12px_rgba(25,169,157,0.6)]",
        className,
      )}
    >
      {icon === "play" ? <Play className="size-4 fill-white" /> : null}
      {children}
      {icon === "arrow" ? <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" /> : null}
    </Link>
  );
}

export function SecondaryButton({ href, children, className, dark = false }: { href: string; children: React.ReactNode; className?: string; dark?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex h-14 items-center justify-center gap-2.5 rounded-full border-2 px-8 text-[16px] font-semibold transition-all hover:-translate-y-0.5",
        dark ? "border-white/30 text-white hover:border-white/60 hover:bg-white/5" : "border-[var(--ink)] bg-white text-[var(--ink)] hover:border-[var(--navy)] hover:text-[var(--navy)]",
        className,
      )}
    >
      {children}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export function CheckList({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-4", className)}>
      {items.map((t) => (
        <li key={t} className="flex items-start gap-3.5 text-[16px] leading-snug text-[var(--ink)] sm:text-[17px]">
          <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[var(--teal)] to-[var(--green)] shadow-[0_4px_10px_-2px_rgba(25,169,157,0.5)]">
            <Check className="size-3.5 text-white" strokeWidth={3} />
          </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

export function Pill({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[var(--teal-bg)] to-[#e3edf8] px-4 py-2 font-heading text-[13px] font-bold uppercase tracking-[0.16em] text-[#0f6d65]">
      {icon}
      {children}
    </span>
  );
}

/** The closing call to action every public page ends on. */
export function CtaBand({ title = "See ShiftDesk running on your roster", sub = "Book a free guided demo. We set up your branches, doctors and shift templates with you." }: { title?: string; sub?: string }) {
  return (
    <section className="px-5 pb-24 pt-8 sm:px-8">
      <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0f2f55] via-[var(--navy)] to-[#14706b] px-6 py-16 text-center shadow-[0_40px_80px_-30px_rgba(27,79,138,0.6)] sm:px-12 sm:py-20">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-[var(--teal)]/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 size-80 rounded-full bg-[var(--green)]/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
        <div className="relative flex flex-col items-center gap-6">
          <h2 className="max-w-[20ch] text-balance font-heading text-[32px] font-bold leading-tight tracking-[-0.02em] text-white sm:text-[46px]">{title}</h2>
          <p className="max-w-[56ch] text-[17px] leading-relaxed text-white/80 sm:text-[18px]">{sub}</p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/contact"
              className="group inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[var(--teal)] to-[var(--green)] px-8 text-[16px] font-bold text-white shadow-[0_14px_34px_-10px_rgba(46,204,113,0.7)] transition-all hover:-translate-y-0.5"
            >
              <Play className="size-4 fill-white" /> Get a Free Demo
            </Link>
            <SecondaryButton href="/pricing" dark>
              View pricing
            </SecondaryButton>
          </div>
          <a href={`mailto:${SALES_EMAIL}`} className="mt-2 inline-flex items-center gap-2 text-[15px] text-white/75 hover:text-white">
            <Mail className="size-4" /> {SALES_EMAIL}
          </a>
        </div>
      </div>
    </section>
  );
}

/** A two-column feature row: copy on one side, a product screen on the other. */
export function Showcase({
  pill,
  title,
  body,
  points,
  visual,
  reverse = false,
  cta,
}: {
  pill: React.ReactNode;
  title: string;
  body: string;
  points: string[];
  visual: React.ReactNode;
  reverse?: boolean;
  cta?: { href: string; label: string };
}) {
  return (
    <div className={cn("grid items-center gap-12 lg:gap-16", reverse ? "lg:grid-cols-[1.25fr_0.85fr]" : "lg:grid-cols-[0.85fr_1.25fr]")}>
      <div className={cn("flex flex-col gap-6", reverse && "lg:order-2")}>
        <div>{pill}</div>
        <h3 className="text-balance font-heading text-[30px] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--ink)] sm:text-[40px]">{title}</h3>
        <p className="text-[17px] leading-[1.75] text-[var(--ink-soft)] sm:text-[18px]">{body}</p>
        <CheckList items={points} />
        {cta ? (
          <Link href={cta.href} className="group mt-1 inline-flex items-center gap-2 self-start text-[16px] font-semibold text-[var(--navy)]">
            {cta.label} <ArrowRight className="size-4 text-[var(--teal)] transition-transform group-hover:translate-x-1" />
          </Link>
        ) : null}
      </div>
      <div className={cn(reverse && "lg:order-1")}>{visual}</div>
    </div>
  );
}

export function GridBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(27,79,138,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(27,79,138,0.06)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_70%)]"
    />
  );
}
