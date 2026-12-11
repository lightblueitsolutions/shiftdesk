import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  CalendarOff,
  ChartColumn,
  Check,
  ClipboardClock,
  FileDown,
  Hospital,
  History,
  IndianRupee,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  Network,
  Share2,
  Smartphone,
  Stethoscope,
  Store,
  UserCog,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PhoneMock } from "@/components/site/mocks/phone";
import { DashboardScreen, LeaveScreen, ReportsScreen, RequestsScreen, ScheduleScreen, TimesheetsScreen, WageScreen } from "@/components/site/mocks/screens";
import { ProductScreen } from "@/components/site/product-screen";
import { CtaBand, GridBackdrop, Pill, PrimaryButton, Section, SectionHead, SecondaryButton, Showcase } from "@/components/site/ui";

export const metadata: Metadata = {
  title: { absolute: "ShiftDesk · Doctor rostering, attendance and fees for clinics" },
  description:
    "Duty rosters, shift swaps, check-ins, leave and doctor fee calculation with TDS, for clinics, hospitals and multi-branch medical groups in India.",
};

const STATS = [
  { value: "2", label: "Doctor categories", sub: "Permanent and On-Call, each with its own rules" },
  { value: "4", label: "Approval workflows", sub: "Swaps, open shifts, leave and time corrections" },
  { value: "6", label: "Ready reports", sub: "From schedule vs. actual to 7th-day checks" },
  { value: "100%", label: "Data isolated", sub: "Per organisation, enforced in the database" },
];

const BUILT_FOR = [
  { icon: Stethoscope, title: "Single-branch clinics", body: "Get the roster, check-ins and leave off WhatsApp and into one place, however many doctors you roster.", eg: "e.g. Family clinics, GP practices, speciality OPDs" },
  { icon: Network, title: "Multi-branch clinic chains", body: "One doctor directory, per-branch rates and approvers, and a branch switcher that every screen follows.", eg: "e.g. Polyclinic groups, dental and skin chains" },
  { icon: Hospital, title: "Hospitals", body: "Round-the-clock duty rosters with permanent staff and an on-call pool, and fees calculated from real hours.", eg: "e.g. Multi-speciality hospitals, nursing homes" },
  { icon: Store, title: "Day-care and diagnostic centres", body: "Short sessions, visiting consultants and hourly fees, all reconciled against actual check-in times.", eg: "e.g. Day-care centres, dialysis units, scan centres" },
  { icon: Users, title: "Groups with on-call pools", body: "On-call doctors mark their availability, and gaps get filled from the pool or posted as open shifts.", eg: "e.g. Emergency cover, weekend and night rotas" },
  { icon: Building2, title: "Medical groups planning to grow", body: "Start with one branch and add the next without moving data. Roles and templates carry over.", eg: "e.g. Groups opening their second to tenth branch" },
];

const MORE = [
  { icon: Bell, title: "Dashboard notifications", body: "Approvals, auto-approvals and swaps in one feed." },
  { icon: Smartphone, title: "Works on any phone", body: "Opens in the browser; install it like an app." },
  { icon: Share2, title: "WhatsApp-ready roster", body: "Share the day's roster as a square image." },
  { icon: FileDown, title: "PDF and sheet exports", body: "Roster PDF, reports and payroll for accounts." },
  { icon: MapPin, title: "Location-checked check-in", body: "Self check-in works inside the branch zone." },
  { icon: UserCog, title: "Counter check-in", body: "Reception logs times for doctors without phones." },
  { icon: KeyRound, title: "Roles and permissions", body: "Tick exactly what each role can see and do." },
  { icon: History, title: "Activity log", body: "Every field change, with old and new values." },
  { icon: Lock, title: "Locked pay months", body: "Final months can’t be changed after locking." },
  { icon: Layers, title: "Shift templates", body: "Weekly, alternate-week, monthly or rotating." },
];

const WHY = [
  { n: "01", title: "Remote by design", body: "The dashboard, notifications and activity log tell you what happened at each branch today, without a single phone call." },
  { n: "02", title: "Process, not heroics", body: "Rosters, swaps and leave follow the same rules every day. A new HR assistant learns it in an afternoon." },
  { n: "03", title: "Replicates cleanly", body: "Templates, roles and approvers carry over, so branch five is set up the way branch one was." },
];

export default function HomePage() {
  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden px-5 pb-10 pt-16 sm:px-8 sm:pt-24">
        <GridBackdrop />
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-[520px] w-[1100px] -translate-x-1/2 rounded-full bg-gradient-to-b from-[var(--teal)]/15 via-[#7fb3e6]/10 to-transparent blur-3xl" />
        <div className="relative mx-auto flex max-w-[1240px] flex-col items-center text-center">
          <span className="inline-flex items-center gap-2.5 rounded-full border border-[var(--line)] bg-white/90 px-5 py-2.5 text-[14px] font-semibold text-[#0f6d65] shadow-[0_8px_24px_-12px_rgba(20,40,80,0.25)]">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--green)] opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-[var(--green)]" />
            </span>
            Clinics · Hospitals · Medical groups
          </span>
          <h1 className="mt-8 max-w-[16ch] text-balance font-heading text-[44px] font-bold leading-[1.02] tracking-[-0.035em] text-[var(--ink)] sm:text-[72px] lg:text-[84px]">
            Every doctor, every shift,{" "}
            <span className="bg-gradient-to-r from-[var(--navy)] via-[#1a86a0] to-[var(--teal)] bg-clip-text text-transparent">accounted for.</span>
          </h1>
          <p className="mt-7 max-w-[60ch] text-pretty text-[17px] leading-[1.75] text-[var(--ink-soft)] sm:text-[20px]">
            One place to roster your doctors, record real check-in times, approve swaps and leave, and calculate every doctor’s fee with TDS. Across every branch, whether you are on site or not.
          </p>
          <div className="mt-10 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            <PrimaryButton href="/contact">Get a Free Demo</PrimaryButton>
            <SecondaryButton href="/pricing">See pricing</SecondaryButton>
          </div>
          <ul className="mt-8 flex flex-wrap justify-center gap-x-7 gap-y-2 text-[15px] text-[var(--ink-soft)]">
            {["Plans from ₹1,200 a month", "Guided onboarding", "No hardware needed"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check className="size-4 text-[var(--teal)]" strokeWidth={3} /> {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto mt-16 max-w-[1180px] sm:mt-20">
          <ProductScreen>
            <DashboardScreen />
          </ProductScreen>
          <div className="absolute -bottom-10 -right-4 hidden w-[230px] lg:block xl:-right-16 xl:w-[250px]">
            <PhoneMock />
          </div>
        </div>
      </section>

      {/* Stats */}
      <Section className="!pt-16 !pb-12">
        <div className="grid overflow-hidden rounded-[28px] border border-[#dbe9ea] bg-white shadow-[0_30px_60px_-30px_rgba(25,169,157,0.35)] sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map((s, i) => (
            <div key={s.label} className={`flex flex-col items-center gap-2 px-6 py-10 text-center ${i > 0 ? "border-t border-[var(--line)] sm:border-t-0 sm:border-l" : ""} ${i === 2 ? "sm:border-l-0 sm:border-t lg:border-l lg:border-t-0" : ""} ${i === 3 ? "sm:border-t lg:border-t-0" : ""}`}>
              <span className="bg-gradient-to-br from-[var(--navy)] to-[var(--teal)] bg-clip-text font-heading text-[52px] font-bold leading-none tracking-tight text-transparent">{s.value}</span>
              <span className="font-heading text-[18px] font-bold text-[var(--ink)]">{s.label}</span>
              <span className="max-w-[26ch] text-[14.5px] leading-relaxed text-[var(--ink-soft)]">{s.sub}</span>
            </div>
          ))}
        </div>
      </Section>

      {/* Built for */}
      <Section>
        <SectionHead
          eyebrow="Built for"
          title="Whatever you run, ShiftDesk fits the way your doctors work"
          sub="One platform, configured per organisation. Start with a single branch and grow into a chain without changing software."
        />
        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {BUILT_FOR.map((b) => (
            <div key={b.title} className="group flex flex-col rounded-[28px] border border-[var(--line)] bg-white p-8 transition-all duration-300 hover:-translate-y-1 hover:border-[#bfe3df] hover:shadow-[0_30px_60px_-30px_rgba(25,169,157,0.45)]">
              <span className="flex size-14 items-center justify-center rounded-[16px] bg-gradient-to-br from-[var(--teal-bg)] to-[#dceaf7] text-[var(--navy)] transition-transform group-hover:scale-105">
                <b.icon className="size-7" />
              </span>
              <h3 className="mt-6 font-heading text-[21px] font-bold text-[var(--ink)]">{b.title}</h3>
              <p className="mt-3 flex-1 text-[16px] leading-[1.7] text-[var(--ink-soft)]">{b.body}</p>
              <p className="mt-6 border-t border-[var(--line)] pt-5 text-[15px] leading-relaxed text-[var(--ink-soft)]">{b.eg}</p>
            </div>
          ))}
        </div>
        <p className="mt-12 flex items-center justify-center gap-3 text-center text-[16px] text-[var(--ink-soft)]">
          <Building2 className="size-5 shrink-0 text-[var(--teal)]" />
          Starting with one branch? Planning ten? The same account scales, with no data migration.
        </p>
      </Section>

      {/* The platform */}
      <Section tint>
        <SectionHead
          eyebrow="The platform"
          title="The real product, screen by screen"
          sub="Every screen below is ShiftDesk as your team will see it. Only the doctor names, times and amounts are sample data."
        />
        <div className="mt-20 flex flex-col gap-28 sm:gap-36">
          <Showcase
            pill={<Pill icon={<CalendarDays className="size-4" />}>Schedule</Pill>}
            title="A month of rosters, built from templates in minutes"
            body="Set each doctor’s pattern once and ShiftDesk fills the month. Hover a date to see who is on duty, click it to edit, and publish when it’s final."
            points={["Weekly, alternate-week, monthly-date and rotating templates", "Draft privately, publish to doctors in one step", "Share the day’s roster to WhatsApp as a square image", "Download the month as a PDF for the notice board"]}
            visual={<ProductScreen size="md"><ScheduleScreen /></ProductScreen>}
            cta={{ href: "/features/schedule", label: "See how scheduling works" }}
          />
          <Showcase
            reverse
            pill={<Pill icon={<ArrowLeftRight className="size-4" />}>Swaps & open shifts</Pill>}
            title="Doctors sort out cover themselves, with your sign-off"
            body="A doctor asks a colleague to swap, the colleague accepts, and a manager approves if your clinic wants that step. The roster updates itself."
            points={["Choose colleague approval, manager approval, both or neither", "Open shifts: the first eligible doctor to claim wins", "Requests expire after 48 hours or an hour before the shift", "Everyone involved is notified at each step"]}
            visual={<ProductScreen size="md"><RequestsScreen /></ProductScreen>}
            cta={{ href: "/features/shift-requests", label: "See how swaps work" }}
          />
          <Showcase
            pill={<Pill icon={<ClipboardClock className="size-4" />}>Timesheets</Pill>}
            title="Real check-in times, from the doctor or the front desk"
            body="Doctors check in from their phone inside the branch zone, or reception records it at the counter. Lates and round-offs follow your rules, not someone’s mood."
            points={["Grace minutes and round-off bands set once", "Waive a late, or deduct it, with a record of who decided", "Time corrections go to one or two approvers", "No-shows stand out on the dashboard"]}
            visual={<ProductScreen size="md"><TimesheetsScreen /></ProductScreen>}
            cta={{ href: "/features/timesheets", label: "See how timesheets work" }}
          />
          <Showcase
            reverse
            pill={<Pill icon={<Smartphone className="size-4" />}>Doctor’s phone</Pill>}
            title="Doctors work from their phone, not from a register"
            body="Each doctor signs in with their own username and sees only their own day: the shift, a one-tap check-in, their requests and their payslips."
            points={["Check in and out with one tap", "Apply for leave, raise a swap, claim an open shift", "See notifications the moment a request is decided", "Opens in the browser, no app store install"]}
            visual={
              <div className="relative mx-auto flex max-w-[420px] items-center justify-center py-6">
                <div aria-hidden="true" className="absolute inset-8 rounded-full bg-gradient-to-br from-[var(--teal)]/25 to-[var(--navy)]/20 blur-3xl" />
                <PhoneMock className="relative max-w-[330px]" />
              </div>
            }
          />
          <Showcase
            pill={<Pill icon={<CalendarOff className="size-4" />}>Leave</Pill>}
            title="Leave that updates the roster by itself"
            body="Doctors apply with a reason and see their balance. Approvers decide in order, trusted doctors can be auto-approved, and approved days come off the roster."
            points={["Monthly quotas with an over-quota warning", "Per-doctor auto-approve, recorded as such", "One or two approvers per branch, in sequence", "Nobody approves their own request"]}
            visual={<ProductScreen size="md"><LeaveScreen /></ProductScreen>}
            cta={{ href: "/features/leave", label: "See how leave works" }}
          />
          <Showcase
            reverse
            pill={<Pill icon={<IndianRupee className="size-4" />}>Wage & fee</Pill>}
            title="From hours worked to amount credited, with TDS"
            body="Fees are calculated from real attendance at each branch’s rate, with overtime, adjustments and TDS. Lock the month and doctors see their payslip with year-to-date totals."
            points={["Per-branch hourly rates for the same doctor", "Overtime, bonus and ad-hoc deductions", "TDS on professional fees on every slip", "Payroll export for your accountant"]}
            visual={<ProductScreen size="md"><WageScreen /></ProductScreen>}
            cta={{ href: "/features/wage-fee", label: "See how fees are calculated" }}
          />
          <Showcase
            pill={<Pill icon={<ChartColumn className="size-4" />}>Reports</Pill>}
            title="Six reports that answer what owners actually ask"
            body="Who worked what was rostered, who is always late, who is running into overtime. On demand, for any branch and period, and exportable."
            points={["Scheduled hours and schedule vs. actual", "Attendance and time-off summaries", "Weekly overtime and 7th-consecutive-day checks", "Export any report as a sheet"]}
            visual={<ProductScreen size="md"><ReportsScreen /></ProductScreen>}
            cta={{ href: "/features/reports", label: "See every report" }}
          />
        </div>
      </Section>

      {/* And more */}
      <Section>
        <SectionHead eyebrow="And more" title="The small things that save hours every week" />
        <div className="mt-16 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {MORE.map((m) => (
            <div key={m.title} className="group rounded-[24px] border border-[var(--line)] bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[var(--teal)] hover:shadow-[0_24px_50px_-28px_rgba(25,169,157,0.6)]">
              <span className="flex size-11 items-center justify-center rounded-[12px] bg-[var(--teal-bg)] text-[#0f6d65]">
                <m.icon className="size-5" />
              </span>
              <h3 className="mt-5 font-heading text-[16.5px] font-bold text-[var(--ink)]">{m.title}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--ink-soft)]">{m.body}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Why */}
      <Section tint>
        <SectionHead eyebrow="Why owners switch" title="Designed for owners who are not standing at the front desk" />
        <div className="mt-16 grid gap-6 md:grid-cols-3">
          {WHY.map((w) => (
            <div key={w.n} className="rounded-[28px] border border-[#dbe9ea] bg-white p-9 shadow-[0_20px_50px_-35px_rgba(27,79,138,0.4)]">
              <span className="bg-gradient-to-br from-[var(--teal)] to-[var(--green)] bg-clip-text font-heading text-[54px] font-bold leading-none text-transparent opacity-80">{w.n}</span>
              <h3 className="mt-5 font-heading text-[22px] font-bold text-[var(--ink)]">{w.title}</h3>
              <p className="mt-3 text-[16px] leading-[1.75] text-[var(--ink-soft)]">{w.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-12 flex justify-center">
          <Link href="/how-it-works" className="group inline-flex items-center gap-2 text-[16px] font-semibold text-[var(--navy)]">
            See exactly how it works <ArrowRight className="size-4 text-[var(--teal)] transition-transform group-hover:translate-x-1" />
          </Link>
        </div>
      </Section>

      <CtaBand />
    </main>
  );
}
