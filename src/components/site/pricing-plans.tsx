"use client";

import { Check, Minus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { EXTRA_DOCTOR_PRICE, MODULES, PLANS, TIER_ORDER, YEARLY_DISCOUNT, formatINR, type PlanTier } from "@/lib/site/content";
import { cn } from "@/lib/utils";

type Billing = "monthly" | "yearly";

const includes = (featureTier: PlanTier, planTier: PlanTier) => TIER_ORDER.indexOf(planTier) >= TIER_ORDER.indexOf(featureTier);

function BillingToggle({ billing, onChange }: { billing: Billing; onChange: (b: Billing) => void }) {
  return (
    <div role="radiogroup" aria-label="Billing period" className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-white p-1.5 shadow-[0_10px_30px_-18px_rgba(20,40,80,0.35)]">
      {(["monthly", "yearly"] as const).map((b) => (
        <button
          key={b}
          type="button"
          role="radio"
          aria-checked={billing === b}
          onClick={() => onChange(b)}
          className={cn(
            "flex h-11 items-center gap-2 rounded-full px-6 text-[15px] font-semibold capitalize transition-all",
            billing === b ? "bg-gradient-to-r from-[var(--navy)] to-[#1d6aa3] text-white shadow-[0_8px_18px_-8px_rgba(27,79,138,0.6)]" : "text-[var(--ink-soft)] hover:text-[var(--ink)]",
          )}
        >
          {b}
          {b === "yearly" ? (
            <span className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-bold", billing === b ? "bg-white/20 text-white" : "bg-[var(--green-bg)] text-[var(--success-ink)]")}>
              Save {Math.round(YEARLY_DISCOUNT * 100)}%
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function PricingPlans() {
  const [billing, setBilling] = useState<Billing>("monthly");

  return (
    <div className="flex min-w-0 flex-col items-center">
      <BillingToggle billing={billing} onChange={setBilling} />

      <div className="mt-14 grid w-full gap-6 md:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const perMonth = p.monthly === null ? null : billing === "monthly" ? p.monthly : p.monthly * (1 - YEARLY_DISCOUNT);
          return (
            <div
              key={p.tier}
              className={cn(
                "relative flex flex-col rounded-[28px] border bg-white p-8 transition-all duration-300 hover:-translate-y-1",
                p.featured
                  ? "border-transparent shadow-[0_0_0_2px_var(--teal),0_40px_80px_-30px_rgba(25,169,157,0.55)]"
                  : "border-[var(--line)] shadow-[0_20px_50px_-40px_rgba(27,79,138,0.5)] hover:shadow-[0_30px_60px_-30px_rgba(27,79,138,0.35)]",
              )}
            >
              {p.featured ? (
                <span className="absolute -top-4 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[var(--teal)] to-[var(--green)] px-4 py-1.5 text-[12.5px] font-bold text-white shadow-[0_8px_18px_-6px_rgba(46,204,113,0.7)]">
                  <Sparkles className="size-3.5" /> Most popular
                </span>
              ) : null}
              <h3 className="font-heading text-[24px] font-bold text-[var(--ink)]">{p.name}</h3>
              <p className="mt-2 min-h-[72px] text-[14.5px] leading-relaxed text-[var(--ink-soft)]">{p.blurb}</p>

              <div className="mt-6 flex min-h-[86px] flex-col justify-end">
                {perMonth === null ? (
                  <>
                    <span className="font-heading text-[40px] font-bold leading-none tracking-tight text-[var(--ink)]">Let’s talk</span>
                    <span className="mt-2 text-[13.5px] text-[var(--ink-soft)]">Priced to your group</span>
                  </>
                ) : (
                  <>
                    <span className="flex items-baseline gap-1.5">
                      <span className="font-heading text-[44px] font-bold leading-none tracking-tight text-[var(--ink)]">{formatINR(perMonth)}</span>
                      <span className="text-[15px] text-[var(--ink-soft)]">/ month</span>
                    </span>
                    <span className="mt-2 text-[13.5px] text-[var(--ink-soft)]">
                      {billing === "yearly" ? (
                        <>
                          <s className="mr-1.5">{formatINR(p.monthly!)}</s>
                          {formatINR(perMonth * 12)} billed yearly
                        </>
                      ) : (
                        "Billed monthly"
                      )}
                    </span>
                  </>
                )}
              </div>

              <div className="mt-6 grid grid-cols-2 gap-2 rounded-[16px] bg-[var(--surface-sunken)] p-3 text-center ring-1 ring-[var(--line)]">
                <span className="text-[13px] font-semibold text-[var(--ink)]">{p.doctors}</span>
                <span className="border-l border-[var(--line)] text-[13px] font-semibold text-[var(--ink)]">{p.branches}</span>
              </div>

              <Link
                href="/contact"
                className={cn(
                  "mt-6 flex h-12 items-center justify-center rounded-full text-[15px] font-bold transition-all hover:-translate-y-0.5",
                  p.featured
                    ? "bg-gradient-to-r from-[var(--navy)] via-[#1d6aa3] to-[var(--teal)] text-white shadow-[0_12px_26px_-10px_rgba(27,79,138,0.6)]"
                    : "border-2 border-[var(--navy)] text-[var(--navy)] hover:bg-[#eef3f9]",
                )}
              >
                {p.cta}
              </Link>

              <div className="mt-8 border-t border-[var(--line)] pt-7">
                {p.inherits ? <p className="mb-4 text-[13.5px] font-bold text-[var(--navy)]">{p.inherits}</p> : <p className="mb-4 text-[13.5px] font-bold text-[var(--navy)]">Includes</p>}
                <ul className="flex flex-col gap-3">
                  {p.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2.5 text-[14.5px] leading-snug text-[var(--ink)]">
                      <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--green-bg)]">
                        <Check className="size-3 text-[var(--success-ink)]" strokeWidth={3.5} />
                      </span>
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-10 max-w-[70ch] text-center text-[15px] leading-relaxed text-[var(--ink-soft)]">
        Need more doctors on your plan? Add each extra doctor for {formatINR(billing === "monthly" ? EXTRA_DOCTOR_PRICE : EXTRA_DOCTOR_PRICE * (1 - YEARLY_DISCOUNT))} a month. Prices are in Indian rupees and exclude GST.
      </p>

      <ComparisonTable />
    </div>
  );
}

function Cell({ on }: { on: boolean }) {
  return on ? (
    <span className="mx-auto flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-[var(--teal)] to-[var(--green)] shadow-[0_4px_10px_-3px_rgba(25,169,157,0.6)]">
      <Check className="size-4 text-white" strokeWidth={3} />
      <span className="sr-only">Included</span>
    </span>
  ) : (
    <span className="mx-auto flex size-7 items-center justify-center">
      <Minus className="size-4 text-[var(--track-off)]" />
      <span className="sr-only">Not included</span>
    </span>
  );
}

function ComparisonTable() {
  const limits: [string, string[]][] = [
    ["Doctors", PLANS.map((p) => p.doctors.replace("Up to ", ""))],
    ["Branches", PLANS.map((p) => p.branches.replace("Up to ", ""))],
  ];
  return (
    <div className="mt-24 w-full min-w-0 max-w-full">
      <div className="mx-auto mb-12 max-w-[700px] text-center">
        <p className="font-heading text-[13px] font-bold uppercase tracking-[0.2em] text-[var(--teal)]">Compare plans</p>
        <h2 className="mt-4 font-heading text-[30px] font-bold tracking-[-0.02em] text-[var(--ink)] sm:text-[40px]">Every feature, plan by plan</h2>
      </div>
      <div className="relative overflow-x-auto rounded-[28px] border border-[var(--line)] bg-white shadow-[0_30px_60px_-45px_rgba(27,79,138,0.5)]">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="bg-[var(--surface-sunken)]">
              <th className="w-[40%] px-7 py-6 font-heading text-[15px] font-bold text-[var(--ink)]">Features</th>
              {PLANS.map((p) => (
                <th key={p.tier} className={cn("w-[15%] px-4 py-6 text-center", p.featured && "bg-[var(--teal-bg)]/60")}>
                  <span className="block font-heading text-[17px] font-bold text-[var(--ink)]">{p.name}</span>
                  <span className="mt-0.5 block text-[13px] font-medium text-[var(--ink-soft)]">{p.monthly === null ? "Let’s talk" : `${formatINR(p.monthly)}/mo`}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {limits.map(([label, values]) => (
              <tr key={label} className="border-t border-[var(--line)]">
                <td className="px-7 py-4 text-[15px] font-semibold text-[var(--ink)]">{label}</td>
                {values.map((v, i) => (
                  <td key={i} className={cn("px-4 py-4 text-center text-[14.5px] font-semibold text-[var(--navy)]", PLANS[i].featured && "bg-[var(--teal-bg)]/30")}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
            {MODULES.map((m) => (
              <ModuleRows key={m.slug} name={m.name} features={m.features} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ModuleRows({ name, features }: { name: string; features: (typeof MODULES)[number]["features"] }) {
  return (
    <>
      <tr className="border-t border-[var(--line)] bg-gradient-to-r from-[#f3f8fc] to-[#f1f9f8]">
        <td colSpan={PLANS.length + 1} className="px-7 py-3 font-heading text-[13px] font-bold uppercase tracking-[0.14em] text-[var(--navy)]">
          {name}
        </td>
      </tr>
      {features.map((f) => (
        <tr key={f.slug} className="border-t border-[var(--line)] transition-colors hover:bg-[var(--surface-sunken)]">
          <td className="px-7 py-4">
            <span className="block text-[15px] font-medium text-[var(--ink)]">{f.name}</span>
            <span className="block text-[13px] text-[var(--ink-soft)]">{f.summary}</span>
          </td>
          {PLANS.map((p) => (
            <td key={p.tier} className={cn("px-4 py-4 text-center", p.featured && "bg-[var(--teal-bg)]/30")}>
              <Cell on={includes(f.plan, p.tier)} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
