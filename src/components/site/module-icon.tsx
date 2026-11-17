import { ArrowLeftRight, CalendarDays, CalendarOff, ChartColumn, ClipboardClock, IndianRupee, ShieldCheck, Stethoscope } from "lucide-react";

import type { Module } from "@/lib/site/content";
import { cn } from "@/lib/utils";

const ICONS = {
  doctors: Stethoscope,
  schedule: CalendarDays,
  requests: ArrowLeftRight,
  timesheets: ClipboardClock,
  leave: CalendarOff,
  wage: IndianRupee,
  reports: ChartColumn,
  admin: ShieldCheck,
} as const;

export function ModuleIcon({ icon, className, size = "md" }: { icon: Module["icon"]; className?: string; size?: "sm" | "md" | "lg" }) {
  const Icon = ICONS[icon];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-[var(--teal-bg)] to-[#dceaf7] text-[var(--navy)]",
        size === "sm" && "size-8 rounded-[9px]",
        size === "md" && "size-11 rounded-[12px]",
        size === "lg" && "size-14 rounded-[16px]",
        className,
      )}
    >
      <Icon className={size === "lg" ? "size-7" : size === "md" ? "size-5" : "size-4"} aria-hidden="true" />
    </span>
  );
}
