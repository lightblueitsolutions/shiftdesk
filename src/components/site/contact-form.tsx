"use client";

import { CheckCircle2, Send } from "lucide-react";
import { useActionState } from "react";

import { submitContact } from "@/lib/site/contact-action";
import { cn } from "@/lib/utils";

const field =
  "h-13 w-full rounded-[14px] border-2 border-[var(--line)] bg-white px-4 text-[15.5px] text-[var(--ink)] outline-none transition-colors placeholder:text-[#9aa3b2] focus:border-[var(--teal)] focus:shadow-[0_0_0_4px_rgba(25,169,157,0.12)]";

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-[14px] font-semibold text-[var(--ink)]">{label}</span>
      {children}
    </label>
  );
}

export function ContactForm() {
  const [state, action, pending] = useActionState(submitContact, null);

  if (state?.ok) {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-gradient-to-br from-[var(--teal)] to-[var(--green)] shadow-[0_12px_28px_-8px_rgba(46,204,113,0.7)]">
          <CheckCircle2 className="size-8 text-white" />
        </span>
        <h3 className="font-heading text-[24px] font-bold text-[var(--ink)]">Request received</h3>
        <p className="max-w-[40ch] text-[16px] leading-relaxed text-[var(--ink-soft)]">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-5 sm:grid-cols-2">
      <F label="Your name">
        <input name="name" required autoComplete="name" placeholder="Dr. Anjali Menon" className={cn(field, "h-[52px]")} />
      </F>
      <F label="Clinic or hospital">
        <input name="organisation" required autoComplete="organization" placeholder="Nila Health Clinics" className={cn(field, "h-[52px]")} />
      </F>
      <F label="Phone">
        <input name="phone" required type="tel" autoComplete="tel" placeholder="+91 98470 12345" className={cn(field, "h-[52px]")} />
      </F>
      <F label="Email">
        <input name="email" required type="email" autoComplete="email" placeholder="you@clinic.in" className={cn(field, "h-[52px]")} />
      </F>
      <F label="Number of doctors">
        <select name="doctors" defaultValue="" className={cn(field, "h-[52px]")}>
          <option value="">Select</option>
          {["1–4", "5–15", "16–50", "50+"].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </F>
      <F label="Number of branches">
        <select name="branches" defaultValue="" className={cn(field, "h-[52px]")}>
          <option value="">Select</option>
          {["1", "2–3", "4–15", "15+"].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </F>
      <div className="sm:col-span-2">
        <F label="Anything we should know?">
          <textarea name="message" rows={4} placeholder="How you roster today, how you pay doctors, what you want to fix first…" className={cn(field, "h-auto py-3.5")} />
        </F>
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      {state && !state.ok ? (
        <p role="alert" className="rounded-[12px] bg-[var(--red-bg)] px-4 py-3 text-[14.5px] text-[var(--red)] sm:col-span-2">
          {state.message}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="flex h-14 items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[var(--navy)] via-[#1d6aa3] to-[var(--teal)] text-[16px] font-bold text-white shadow-[0_14px_30px_-10px_rgba(27,79,138,0.55)] transition-all hover:-translate-y-0.5 disabled:opacity-70 sm:col-span-2"
      >
        <Send className="size-4" /> {pending ? "Sending…" : "Request a Free Demo"}
      </button>
    </form>
  );
}
