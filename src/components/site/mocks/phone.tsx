import { ArrowLeftRight, CalendarOff, Check, ChevronRight, IndianRupee, MapPin, Menu, Signal, Wifi } from "lucide-react";

import { cn } from "@/lib/utils";

import { ScaledScreen } from "../scaled-screen";
import { MBadge } from "./primitives";

/** Dr. Anjali Menon's own ShiftDesk on her phone: the doctor's view. */
function DoctorPhoneView() {
  return (
    <div className="flex h-[852px] w-[393px] flex-col bg-[var(--bg)] font-sans text-[14px] text-[var(--ink)]">
      <div className="flex h-[54px] shrink-0 items-end justify-between bg-white px-8 pb-2 text-[15px] font-semibold">
        <span>9:41</span>
        <span className="flex items-center gap-1.5">
          <Signal className="size-4" strokeWidth={2.5} />
          <Wifi className="size-4" strokeWidth={2.5} />
          <span className="h-[12px] w-[24px] rounded-[4px] border-2 border-[var(--ink)] p-[1px]">
            <span className="block h-full w-[75%] rounded-[1px] bg-[var(--ink)]" />
          </span>
        </span>
      </div>
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--line)] bg-white px-5">
        <span className="flex items-center gap-2">
          <img src="/logos/shiftdesk-app-icon.svg" alt="" className="size-7" />
          <img src="/logos/shiftdesk-wordmark.svg" alt="" className="h-[18px] w-auto" />
        </span>
        <Menu className="size-6 text-[var(--ink-soft)]" />
      </div>

      <div className="flex flex-1 flex-col gap-3.5 overflow-hidden p-4">
        <div>
          <div className="text-[13px] text-[var(--ink-soft)]">Wed, 18 Nov · Edappally</div>
          <div className="font-heading text-[22px] font-bold">Good morning, Dr. Anjali</div>
        </div>

        <div className="rounded-[16px] bg-gradient-to-br from-[var(--navy)] to-[#1f6aa8] p-4 text-white shadow-[0_12px_28px_rgba(27,79,138,0.35)]">
          <div className="flex items-center justify-between text-[12px] text-white/80">
            <span>Today’s shift</span>
            <span className="flex items-center gap-1">
              <MapPin className="size-3.5" /> Inside branch zone
            </span>
          </div>
          <div className="mt-1 font-mono text-[30px] font-semibold tracking-tight">08:51:42</div>
          <div className="text-[13px] text-white/85">09:00 AM – 03:00 PM · General OPD</div>
          <div className="mt-3.5 flex h-12 items-center justify-center gap-2 rounded-[12px] bg-gradient-to-r from-[var(--teal)] to-[var(--green)] text-[16px] font-bold text-white shadow-[0_8px_18px_rgba(25,169,157,0.45)]">
            <Check className="size-5" strokeWidth={3} /> Check In
          </div>
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-white p-3.5">
          <div className="mb-1.5 font-heading text-[14px] font-semibold">Notifications</div>
          {[
            ["Dr. Arjun Nair accepted your swap for 23 Nov", "positive", "Swap"],
            ["Your Casual Leave (26–27 Nov) was auto-approved", "positive", "Leave"],
            ["October payslip is ready: ₹1,19,475 credited", "info", "Pay"],
          ].map(([t, tone, k]) => (
            <div key={t} className="flex items-center gap-2 border-t border-[var(--line)] py-2 first:border-t-0">
              <span className={cn("size-2 shrink-0 rounded-full", tone === "positive" ? "bg-[var(--green)]" : "bg-[var(--teal)]")} />
              <span className="flex-1 text-[12.5px] leading-snug">{t}</span>
              <MBadge tone={tone as "positive" | "info"}>{k}</MBadge>
            </div>
          ))}
        </div>

        <div className="rounded-[14px] border border-[var(--line)] bg-white p-3.5">
          <div className="mb-1 flex items-center justify-between">
            <span className="font-heading text-[14px] font-semibold">My Upcoming Shifts</span>
            <span className="text-[12px] font-semibold text-[var(--navy)]">View all</span>
          </div>
          {[
            ["Thu 19 Nov", "09:00 – 15:00", "Edappally"],
            ["Fri 20 Nov", "14:00 – 20:00", "Kakkanad"],
            ["Sat 21 Nov", "Weekly off", ""],
            ["Sun 22 Nov", "09:00 – 15:00", "Edappally"],
          ].map(([day, t, b]) => (
            <div key={day} className="flex items-center justify-between border-t border-[var(--line)] py-2 first:border-t-0">
              <span className="text-[13px] font-semibold">{day}</span>
              <span className="text-right text-[12px] text-[var(--ink-soft)]">
                <span className="font-mono">{t}</span>
                {b ? ` · ${b}` : ""}
              </span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            [CalendarOff, "Apply leave"],
            [ArrowLeftRight, "Raise swap"],
            [IndianRupee, "Payslips"],
          ].map(([Icon, l]) => {
            const I = Icon as typeof Check;
            return (
              <div key={l as string} className="flex flex-col items-center gap-1.5 rounded-[14px] border border-[var(--line)] bg-white py-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-[var(--teal-bg)] text-[#0f6d65]">
                  <I className="size-[18px]" />
                </span>
                <span className="text-[12px] font-semibold">{l as string}</span>
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between rounded-[14px] border border-[var(--line)] bg-white px-3.5 py-3 text-[13px]">
          <span>Recent time entries</span>
          <ChevronRight className="size-4 text-[var(--ink-soft)]" />
        </div>
      </div>
      <div className="flex h-8 shrink-0 items-center justify-center bg-[var(--bg)]">
        <span className="h-[5px] w-[134px] rounded-full bg-[var(--ink)]" />
      </div>
    </div>
  );
}

/** An iPhone 14 Pro: dynamic island, thin bezel, side buttons. */
export function PhoneMock({ className }: { className?: string }) {
  return (
    <div className={cn("relative mx-auto w-full max-w-[320px]", className)}>
      <span className="absolute -left-[3px] top-[18%] h-[6%] w-[3px] rounded-l bg-[#2a2f3a]" />
      <span className="absolute -left-[3px] top-[27%] h-[9%] w-[3px] rounded-l bg-[#2a2f3a]" />
      <span className="absolute -left-[3px] top-[38%] h-[9%] w-[3px] rounded-l bg-[#2a2f3a]" />
      <span className="absolute -right-[3px] top-[30%] h-[13%] w-[3px] rounded-r bg-[#2a2f3a]" />
      <div className="rounded-[54px] bg-gradient-to-b from-[#3a404c] via-[#1d2129] to-[#3a404c] p-[3px] shadow-[0_40px_80px_-20px_rgba(15,40,80,0.45),0_18px_36px_-18px_rgba(15,40,80,0.35)]">
        <div className="rounded-[51px] bg-[#0b0d12] p-[11px]">
          <div className="relative overflow-hidden rounded-[41px]">
            <ScaledScreen width={393} height={852}>
              <DoctorPhoneView />
            </ScaledScreen>
            <span className="absolute left-1/2 top-[1.4%] h-[4%] w-[32%] -translate-x-1/2 rounded-full bg-black" />
          </div>
        </div>
      </div>
    </div>
  );
}
