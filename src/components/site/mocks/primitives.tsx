import { ChevronDown, LogOut, Settings } from "lucide-react";

import { BRANCH, VIEWER } from "@/lib/site/sample";
import { cn } from "@/lib/utils";

export type Tone = "positive" | "warning" | "danger" | "neutral" | "info";

const TONE: Record<Tone, string> = {
  positive: "bg-[var(--green-bg)] text-[var(--success-ink)]",
  warning: "bg-[var(--amber-bg)] text-[var(--amber)]",
  danger: "bg-[var(--red-bg)] text-[var(--red)]",
  neutral: "bg-[var(--neutral-bg)] text-[var(--ink-soft)]",
  info: "bg-[var(--teal-bg)] text-[#127a71]",
};

export function MBadge({ tone = "neutral", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2 py-[3px] text-[11px] font-semibold leading-none", TONE[tone], className)}>
      {children}
    </span>
  );
}

const AVATAR = ["bg-[var(--teal-bg)] text-[#127a71]", "bg-[#e8eef7] text-[var(--navy)]", "bg-[var(--green-bg)] text-[var(--success-ink)]", "bg-[#fdf0e6] text-[#a4520d]"];

export function MAvatar({ initials, i = 0, size = 28 }: { initials: string; i?: number; size?: number }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-semibold", AVATAR[i % AVATAR.length])}
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {initials}
    </span>
  );
}

export function MCard({ title, sub, right, children, className }: { title?: string; sub?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col rounded-[12px] border border-[var(--line)] bg-white", className)}>
      {title ? (
        <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-4">
          <div>
            <div className="font-heading text-[15px] font-semibold text-[var(--ink)]">{title}</div>
            {sub ? <div className="mt-0.5 text-[12px] text-[var(--ink-soft)]">{sub}</div> : null}
          </div>
          {right}
        </div>
      ) : null}
      <div className="flex-1 px-5 pb-4">{children}</div>
    </div>
  );
}

const TABS = ["Dashboard", "Doctors", "Schedule", "Timesheets", "Leave", "Wage & Fee", "Reports"];

/** The ShiftDesk top bar exactly as the app draws it, without browser chrome. */
export function MTopBar({ active }: { active: string }) {
  return (
    <div className="flex h-16 shrink-0 items-center gap-4 border-b border-[var(--line)] bg-white px-6">
      <span className="flex shrink-0 items-center gap-2.5">
        <img src="/logos/shiftdesk-app-icon.svg" alt="" className="size-8" />
        <img src="/logos/shiftdesk-wordmark.svg" alt="" className="h-5 w-auto" />
      </span>
      <span className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[9px] border border-[var(--line)] bg-[var(--surface-sunken)] px-3 py-1.5 text-[13px]">
        <span className="font-mono text-[11px] font-medium text-[var(--ink-soft)]">{BRANCH.code}</span>
        <span className="font-semibold text-[var(--ink)]">{BRANCH.short}</span>
        <ChevronDown className="size-3.5 text-[var(--ink-soft)]" />
      </span>
      <nav className="flex h-full items-stretch">
        {TABS.map((t) => (
          <span
            key={t}
            className={cn(
              "flex items-center gap-1 whitespace-nowrap border-b-2 px-2 text-[13px] font-medium",
              t === active ? "border-[var(--teal)] font-semibold text-[var(--navy)]" : "border-transparent text-[var(--ink-soft)]",
            )}
          >
            {t}
            {t !== "Dashboard" ? <ChevronDown className="size-2.5 opacity-70" strokeWidth={3} /> : null}
          </span>
        ))}
      </nav>
      <span className="min-w-0 flex-1" />
      <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--teal)] px-3 py-1.5 text-[12px] font-bold tabular-nums text-white">
        <span className="size-1.5 rounded-full bg-white" />
        09:42:15 AM
      </span>
      <Settings className="size-[18px] shrink-0 text-[var(--ink-soft)]" />
      <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[13.5px] font-medium text-[var(--ink)]">
        {VIEWER.first} <span className="text-[var(--ink-soft)]">•</span> {VIEWER.initials}
        <ChevronDown className="size-3 text-[var(--ink-soft)]" />
      </span>
      <LogOut className="size-[18px] shrink-0 text-[var(--ink-soft)]" />
    </div>
  );
}

/** A full app screen filling its canvas: top bar over the gray canvas. */
export function MApp({ active, children }: { active: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full w-full flex-col bg-[var(--bg)] font-sans text-[13.5px] text-[var(--ink)]">
      <MTopBar active={active} />
      <div className="flex-1 overflow-hidden px-8 py-6">{children}</div>
    </div>
  );
}

export function MPageHead({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <div className="font-heading text-[24px] font-bold tracking-tight">{title}</div>
        {sub ? <div className="mt-1 text-[13px] text-[var(--ink-soft)]">{sub}</div> : null}
      </div>
      {right ? <div className="flex items-center gap-2">{right}</div> : null}
    </div>
  );
}

export function MButton({ children, variant = "primary" }: { children: React.ReactNode; variant?: "primary" | "outline" }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3.5 text-[13px] font-semibold",
        variant === "primary" ? "bg-[var(--navy)] text-white" : "border border-[var(--line)] bg-white text-[var(--ink)]",
      )}
    >
      {children}
    </span>
  );
}

export function MTable({ head, rows, widths }: { head: string[]; rows: React.ReactNode[][]; widths?: string }) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-[var(--line)] bg-white">
      <div className="grid border-b border-[var(--line)] bg-[var(--surface-sunken)] px-5 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-[var(--ink-soft)]" style={{ gridTemplateColumns: widths }}>
        {head.map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
      {rows.map((r, i) => (
        <div key={i} className="grid items-center border-b border-[var(--line)] px-5 py-[11px] last:border-b-0" style={{ gridTemplateColumns: widths }}>
          {r.map((c, j) => (
            <span key={j} className="min-w-0 truncate">
              {c}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

export function MDoctor({ name, initials, i, sub }: { name: string; initials: string; i: number; sub?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <MAvatar initials={initials} i={i} />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{name}</span>
        {sub ? <span className="block truncate text-[11.5px] text-[var(--ink-soft)]">{sub}</span> : null}
      </span>
    </span>
  );
}
