import { ArrowLeftRight, Bell, CalendarOff, ChevronLeft, ChevronRight, ClipboardPen, Download, Lock, Megaphone, Plus, Share2 } from "lucide-react";

import { DOCTORS as D, ORG, TODAY, VIEWER } from "@/lib/site/sample";
import { cn } from "@/lib/utils";

import { MApp, MAvatar, MBadge, MButton, MCard, MDoctor, MPageHead, MTable, type Tone } from "./primitives";

const mono = "font-mono text-[12.5px] font-medium";

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

const NOTES: { text: string; kind: string; tone: Tone; when: string }[] = [
  { text: "Dr. Arjun Nair and Dr. Imran Qureshi swapped shifts between themselves", kind: "Swap", tone: "positive", when: "4m ago" },
  { text: "Dr. Anjali Menon’s Casual Leave (2 days) was auto-approved", kind: "Leave", tone: "positive", when: "18m ago" },
  { text: "Dr. Priya Malhotra’s time correction was approved by Suresh Kumar", kind: "Regularisation", tone: "positive", when: "1h ago" },
  { text: "Dr. Neha Gupta claimed the open shift for 20 Nov; awaiting a manager", kind: "Open shift", tone: "warning", when: "2h ago" },
  { text: "Dr. Vikram Rathore applied for Sick Leave (1 day)", kind: "Leave", tone: "warning", when: "3h ago" },
];

const DOT: Record<Tone, string> = {
  positive: "bg-[var(--green)]",
  warning: "bg-[var(--amber)]",
  danger: "bg-[var(--red)]",
  neutral: "bg-[var(--track-off)]",
  info: "bg-[var(--teal)]",
};

export function DashboardScreen() {
  const working = [
    [D.anjali, "08:52 AM", "09:00 – 03:00"],
    [D.karthik, "08:58 AM", "09:00 – 03:00"],
    [D.fathima, "09:11 AM", "09:00 – 01:00"],
    [D.aditya, "09:04 AM", "09:00 – 05:00"],
  ] as const;
  const today = [
    [D.anjali, "Working", "positive"],
    [D.aditya, "Working", "positive"],
    [D.fathima, "Working", "positive"],
    [D.karthik, "Working", "positive"],
    [D.meera, "No-show", "danger"],
    [D.sana, "On leave", "neutral"],
  ] as const;
  return (
    <MApp active="Dashboard">
      <div className="mx-auto flex max-w-[1260px] flex-col gap-5">
        <MPageHead
          title={ORG}
          sub={`Signed in as ${VIEWER.name} · ${TODAY}`}
          right={
            <>
              <MButton variant="outline">
                <Megaphone className="size-4" /> Log a complaint or review
              </MButton>
              <span className="flex h-9 w-56 items-center justify-between rounded-[8px] border border-[var(--line)] bg-white px-3 text-[13px] text-[var(--ink-soft)]">
                — Preview a doctor — <ChevronRight className="size-3.5 rotate-90" />
              </span>
            </>
          }
        />
        <MCard
          title="Notifications"
          sub="Updates from the last 7 days"
          right={<Bell className="size-4 text-[var(--navy)]" />}
        >
          <div className="divide-y divide-[var(--line)]">
            {NOTES.map((n) => (
              <div key={n.text} className="flex items-center gap-3 py-2.5">
                <span className={cn("size-2 rounded-full", DOT[n.tone])} />
                <span className="flex-1 truncate">{n.text}</span>
                <MBadge tone={n.tone}>{n.kind}</MBadge>
                <span className="w-16 text-right text-[12px] text-[var(--ink-soft)]">{n.when}</span>
              </div>
            ))}
          </div>
        </MCard>
        <div className="grid grid-cols-3 gap-5">
          <MCard title="Pending Approvals">
            {[
              [ArrowLeftRight, "Swap requests", 3],
              [Megaphone, "Open shift claims", 1],
              [CalendarOff, "Leave requests", 4],
              [ClipboardPen, "Regularisations", 2],
            ].map(([Icon, label, n]) => {
              const I = Icon as typeof Bell;
              return (
                <div key={label as string} className="flex items-center justify-between py-2">
                  <span className="flex items-center gap-2 text-[var(--ink-soft)]">
                    <I className="size-4" /> {label as string}
                  </span>
                  <span className="flex size-6 items-center justify-center rounded-full bg-[#e8eef7] text-[12px] font-semibold text-[var(--navy)]">{n as number}</span>
                </div>
              );
            })}
          </MCard>
          <MCard title="Who’s Working" sub={TODAY}>
            <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-[var(--success-ink)]">Working · 4</div>
            {working.map(([doc, at], i) => (
              <div key={doc.name} className="flex items-center justify-between py-1.5">
                <MDoctor name={doc.name} initials={doc.initials} i={i} />
                <span className={cn(mono, "text-[var(--ink-soft)]")}>in {at}</span>
              </div>
            ))}
            <div className="mb-1 mt-2 text-[11px] font-bold uppercase tracking-wide text-[var(--red)]">No show · 1</div>
            <div className="flex items-center justify-between py-1">
              <MDoctor name={D.meera.name} initials={D.meera.initials} i={2} />
              <span className={cn(mono, "text-[var(--ink-soft)]")}>09:00 – 02:00</span>
            </div>
          </MCard>
          <MCard title="Today’s Shifts" sub={TODAY}>
            {today.map(([doc, label, tone]) => (
              <div key={doc.name} className="mb-2 flex items-center justify-between rounded-[8px] border border-[var(--line)] px-3 py-2">
                <span className="font-medium">{doc.name}</span>
                <MBadge tone={tone}>{label}</MBadge>
              </div>
            ))}
          </MCard>
        </div>
      </div>
    </MApp>
  );
}

/* ------------------------------------------------------------------ */
/* Schedule                                                            */
/* ------------------------------------------------------------------ */

const ROTA = [
  [D.anjali, D.karthik, D.fathima],
  [D.arjun, D.priya, D.aditya],
  [D.meera, D.imran, D.vikram],
  [D.sana, D.karthik, D.kavya],
  [D.anjali, D.arjun, D.thomas],
  [D.priya, D.fathima, D.sreekanth],
  [D.neha, D.lakshmi],
];
const CHIP = ["bg-[var(--teal-bg)] text-[#0f6d65]", "bg-[#e8eef7] text-[var(--navy)]", "bg-[#fdf3e7] text-[#9a4a0b]"];

export function ScheduleScreen() {
  // November 2026 starts on a Sunday.
  const cells = Array.from({ length: 35 }, (_, i) => i + 1);
  return (
    <MApp active="Schedule">
      <MPageHead
        title="Schedule"
        sub="Edappally · November 2026 · 16 doctors"
        right={
          <>
            <span className="flex items-center gap-1 rounded-[8px] border border-[var(--line)] bg-white p-1">
              <ChevronLeft className="size-4 text-[var(--ink-soft)]" />
              <span className="px-2 text-[13px] font-semibold">November 2026</span>
              <ChevronRight className="size-4 text-[var(--ink-soft)]" />
            </span>
            <MBadge tone="positive">Published</MBadge>
            <MButton variant="outline">
              <Download className="size-4" /> PDF
            </MButton>
            <MButton>
              <Plus className="size-4" /> Add Shift
            </MButton>
          </>
        }
      />
      <div className="relative overflow-hidden rounded-[12px] border border-[var(--line)] bg-white">
        <div className="grid grid-cols-7 border-b border-[var(--line)] bg-[var(--surface-sunken)] text-[11.5px] font-semibold uppercase tracking-wide text-[var(--ink-soft)]">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <span key={d} className="px-3 py-2">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((n) => {
            const inMonth = n <= 30;
            const docs = inMonth ? ROTA[(n * 3) % ROTA.length] : [];
            const selected = n === 18;
            return (
              <div
                key={n}
                className={cn(
                  "h-[102px] border-b border-r border-[var(--line)] p-2 [&:nth-child(7n)]:border-r-0",
                  !inMonth && "bg-[var(--surface-sunken)]",
                  selected && "relative z-10 bg-[var(--teal-bg)]/50 ring-2 ring-inset ring-[var(--teal)]",
                )}
              >
                <div className={cn("mb-1.5 flex size-6 items-center justify-center rounded-full text-[12px] font-semibold", selected ? "bg-[var(--teal)] text-white" : "text-[var(--ink-soft)]")}>
                  {inMonth ? n : n - 30}
                </div>
                <div className="flex flex-col gap-1">
                  {docs.slice(0, 3).map((doc, i) => (
                    <span key={doc.name} className={cn("truncate rounded-[5px] px-1.5 py-[3px] text-[11px] font-semibold", CHIP[i])}>
                      <span className="font-mono font-medium">{i === 2 ? "14–20" : "09–15"}</span> {doc.name.replace("Dr. ", "")}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="absolute left-[calc(4/7*100%-6px)] top-[240px] w-[290px] rounded-[10px] bg-[var(--ink)] p-3.5 text-white shadow-[var(--shadow-popover)]">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-heading text-[13px] font-semibold">Wed, 18 Nov</span>
            <span className="flex items-center gap-1 text-[11px] text-white/70">
              <Share2 className="size-3" /> Share roster
            </span>
          </div>
          {[
            [D.anjali, "09:00 – 15:00"],
            [D.karthik, "09:00 – 15:00"],
            [D.fathima, "09:00 – 13:00"],
            [D.aditya, "09:00 – 17:00"],
            [D.meera, "14:00 – 20:00"],
          ].map(([doc, t]) => (
            <div key={(doc as typeof D.anjali).name} className="flex justify-between py-0.5 text-[12px]">
              <span>{(doc as typeof D.anjali).name}</span>
              <span className="font-mono text-white/80">{t as string}</span>
            </div>
          ))}
        </div>
      </div>
    </MApp>
  );
}

/* ------------------------------------------------------------------ */
/* Shift requests                                                      */
/* ------------------------------------------------------------------ */

export function RequestsScreen() {
  const rows: [typeof D.anjali, typeof D.anjali, string, string, Tone, string][] = [
    [D.arjun, D.imran, "Thu 19 Nov · 09–15", "Sat 21 Nov · 14–20", "positive", "Approved"],
    [D.priya, D.sana, "Fri 20 Nov · 14–20", "Mon 23 Nov · 09–15", "warning", "Awaiting approver"],
    [D.vikram, D.aditya, "Sat 21 Nov · 09–17", "—  (cover only)", "warning", "Awaiting colleague"],
    [D.kavya, D.meera, "Sun 22 Nov · 09–15", "Tue 24 Nov · 09–15", "positive", "Approved"],
    [D.karthik, D.anjali, "Mon 23 Nov · 14–20", "Wed 25 Nov · 14–20", "danger", "Declined"],
    [D.fathima, D.priya, "Tue 17 Nov · 09–13", "Thu 19 Nov · 09–13", "neutral", "Expired"],
    [D.imran, D.rahul, "Wed 25 Nov · 20–08", "—  (cover only)", "positive", "Approved"],
    [D.sana, D.kavya, "Thu 26 Nov · 09–15", "Sat 28 Nov · 09–15", "warning", "Awaiting approver"],
    [D.aditya, D.vikram, "Fri 27 Nov · 09–17", "Mon 30 Nov · 09–17", "positive", "Approved"],
    [D.meera, D.fathima, "Sat 28 Nov · 14–20", "Tue 1 Dec · 14–20", "warning", "Awaiting colleague"],
  ];
  return (
    <MApp active="Schedule">
      <MPageHead
        title="Shift Swaps"
        sub="Swaps expire after 48 hours, or one hour before the shift"
        right={
          <>
            <MButton variant="outline">Open Shifts</MButton>
            <MButton>
              <ArrowLeftRight className="size-4" /> Raise a Swap
            </MButton>
          </>
        }
      />
      <div className="mb-4 flex gap-2">
        {[
          ["All", 14],
          ["Awaiting colleague", 2],
          ["Awaiting approver", 3],
          ["Approved", 7],
          ["Declined", 1],
        ].map(([l, n], i) => (
          <span key={l as string} className={cn("rounded-full px-3 py-1.5 text-[12.5px] font-semibold", i === 0 ? "bg-[var(--navy)] text-white" : "border border-[var(--line)] bg-white text-[var(--ink-soft)]")}>
            {l} <span className="ml-1 opacity-70">{n}</span>
          </span>
        ))}
      </div>
      <MTable
        widths="1.3fr 1.3fr 1.1fr 1.1fr 0.9fr 0.7fr"
        head={["Requested by", "Swap with", "Gives", "Takes", "Status", ""]}
        rows={rows.map(([a, b, gives, takes, tone, status], i) => [
          <MDoctor key="a" name={a.name} initials={a.initials} i={i} sub={a.specialty} />,
          <MDoctor key="b" name={b.name} initials={b.initials} i={i + 1} sub={b.specialty} />,
          <span key="g" className={mono}>{gives}</span>,
          <span key="t" className={mono}>{takes}</span>,
          <MBadge key="s" tone={tone}>{status}</MBadge>,
          tone === "warning" ? (
            <span key="r" className="rounded-[7px] bg-[var(--teal-bg)] px-2.5 py-1 text-[12px] font-semibold text-[#0f6d65]">Review</span>
          ) : (
            <span key="r" className="text-[12px] text-[var(--ink-soft)]">View</span>
          ),
        ])}
      />
    </MApp>
  );
}

/* ------------------------------------------------------------------ */
/* Timesheets                                                          */
/* ------------------------------------------------------------------ */

export function TimesheetsScreen() {
  const rows: [typeof D.anjali, string, string, string, string, Tone, string][] = [
    [D.anjali, "09:00 – 15:00", "08:52", "15:06", "6h 00m", "positive", "On time"],
    [D.karthik, "09:00 – 15:00", "08:58", "15:02", "6h 00m", "positive", "On time"],
    [D.fathima, "09:00 – 13:00", "09:11", "13:04", "4h 00m", "info", "Within grace"],
    [D.aditya, "09:00 – 17:00", "09:24", "17:10", "7h 30m", "neutral", "Late · waived"],
    [D.priya, "14:00 – 20:00", "14:38", "20:05", "5h 30m", "danger", "Late · deducted"],
    [D.imran, "20:00 – 08:00", "19:55", "08:03", "12h 00m", "positive", "On time"],
    [D.meera, "09:00 – 14:00", "—", "—", "—", "danger", "No-show"],
    [D.thomas, "14:00 – 20:00", "13:57", "20:12", "6h 00m", "positive", "On time"],
    [D.kavya, "14:00 – 20:00", "14:06", "20:01", "6h 00m", "info", "Within grace"],
  ];
  return (
    <MApp active="Timesheets">
      <MPageHead
        title="Attendance Log"
        sub="Edappally · Wed, 18 Nov 2026 · rounded to 15-minute bands, 10-minute grace"
        right={
          <>
            <MButton variant="outline">Regularisation · 2</MButton>
            <MButton>
              <Download className="size-4" /> Export
            </MButton>
          </>
        }
      />
      <div className="mb-4 grid grid-cols-4 gap-4">
        {[
          ["Rostered", "10", "text-[var(--ink)]"],
          ["Checked in", "9", "text-[var(--success-ink)]"],
          ["Late", "2", "text-[var(--amber)]"],
          ["No-show", "1", "text-[var(--red)]"],
        ].map(([l, n, c]) => (
          <div key={l} className="rounded-[12px] border border-[var(--line)] bg-white px-5 py-3.5">
            <div className="text-[12px] text-[var(--ink-soft)]">{l}</div>
            <div className={cn("font-heading text-[24px] font-bold", c)}>{n}</div>
          </div>
        ))}
      </div>
      <MTable
        widths="1.6fr 1fr 0.7fr 0.7fr 0.7fr 0.6fr 0.9fr"
        head={["Doctor", "Scheduled", "In", "Out", "Paid", "Mode", "Status"]}
        rows={rows.map(([doc, sched, inn, out, paid, tone, status], i) => [
          <MDoctor key="d" name={doc.name} initials={doc.initials} i={i} sub={doc.category} />,
          <span key="s" className={mono}>{sched}</span>,
          <span key="i" className={mono}>{inn}</span>,
          <span key="o" className={mono}>{out}</span>,
          <span key="p" className={mono}>{paid}</span>,
          <span key="m" className="text-[12px] text-[var(--ink-soft)]">{i % 3 === 1 ? "Counter" : "Phone"}</span>,
          <MBadge key="b" tone={tone}>{status}</MBadge>,
        ])}
      />
    </MApp>
  );
}

/* ------------------------------------------------------------------ */
/* Leave                                                               */
/* ------------------------------------------------------------------ */

export function LeaveScreen() {
  const rows: [typeof D.anjali, string, string, string, Tone, string, boolean][] = [
    [D.vikram, "Sick Leave", "19 Nov", "1", "warning", "Pending", false],
    [D.kavya, "Casual Leave", "24 – 27 Nov", "4", "warning", "Pending", true],
    [D.anjali, "Casual Leave", "26 – 27 Nov", "2", "positive", "Auto-approved", false],
    [D.sana, "Earned Leave", "16 – 20 Nov", "5", "positive", "Approved", false],
    [D.rahul, "Casual Leave", "21 Nov", "1", "positive", "Approved", false],
    [D.lakshmi, "Sick Leave", "12 Nov", "1", "danger", "Declined", false],
    [D.arjun, "Casual Leave", "30 Nov", "1", "neutral", "Withdrawn", false],
    [D.priya, "Earned Leave", "1 – 3 Dec", "3", "positive", "Auto-approved", false],
    [D.imran, "Casual Leave", "5 Dec", "1", "warning", "Pending", false],
    [D.neha, "Sick Leave", "9 Nov", "1", "positive", "Approved", false],
    [D.karthik, "Casual Leave", "10 – 11 Dec", "2", "positive", "Auto-approved", false],
  ];
  return (
    <MApp active="Leave">
      <MPageHead title="Leave Requests" sub="Approvals for Edappally go to Suresh Kumar, then Dr. Aditya Verma" right={<MButton><Plus className="size-4" /> Apply for Leave</MButton>} />
      <MTable
        widths="1.6fr 1fr 1fr 0.5fr 1.2fr 0.6fr"
        head={["Doctor", "Type", "Dates", "Days", "Status", ""]}
        rows={rows.map(([doc, type, dates, days, tone, status, over], i) => [
          <MDoctor key="d" name={doc.name} initials={doc.initials} i={i} sub={doc.specialty} />,
          <span key="t">{type}</span>,
          <span key="r" className={mono}>{dates}</span>,
          <span key="n" className={mono}>{days}</span>,
          <span key="s" className="flex items-center gap-1.5">
            <MBadge tone={tone}>{status}</MBadge>
            {over ? <MBadge tone="danger">Over quota</MBadge> : null}
          </span>,
          tone === "warning" ? (
            <span key="a" className="rounded-[7px] bg-[var(--teal-bg)] px-2.5 py-1 text-[12px] font-semibold text-[#0f6d65]">Review</span>
          ) : (
            <span key="a" className="text-[12px] text-[var(--ink-soft)]">View</span>
          ),
        ])}
      />
    </MApp>
  );
}

/* ------------------------------------------------------------------ */
/* Wage & Fee                                                          */
/* ------------------------------------------------------------------ */

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function WageScreen() {
  const rows: [typeof D.anjali, number, string, string, number][] = [
    [D.anjali, 24, "138h 30m", "6h 00m", 900],
    [D.aditya, 22, "152h 00m", "11h 30m", 1400],
    [D.karthik, 25, "146h 00m", "4h 00m", 850],
    [D.fathima, 20, "92h 00m", "0h 00m", 1100],
    [D.priya, 21, "118h 30m", "2h 30m", 950],
    [D.imran, 12, "144h 00m", "8h 00m", 800],
    [D.thomas, 9, "54h 00m", "0h 00m", 750],
    [D.meera, 19, "101h 00m", "0h 00m", 1000],
    [D.sana, 16, "82h 00m", "0h 00m", 1050],
    [D.arjun, 23, "131h 30m", "3h 30m", 1000],
    [D.neha, 7, "42h 00m", "0h 00m", 700],
  ];
  return (
    <MApp active="Wage & Fee">
      <MPageHead
        title="Monthly Fee Report"
        sub="Edappally · October 2026 · TDS on professional fees"
        right={
          <>
            <MBadge tone="neutral">
              <Lock className="mr-1 size-3" /> Locked 2 Nov
            </MBadge>
            <MButton variant="outline">Payroll Export</MButton>
            <MButton>
              <Download className="size-4" /> Download
            </MButton>
          </>
        }
      />
      <MTable
        widths="1.6fr 0.5fr 0.9fr 0.8fr 0.6fr 0.9fr 0.8fr 0.9fr"
        head={["Doctor", "Days", "Regular", "Overtime", "Rate/hr", "Gross", "TDS 10%", "Credited"]}
        rows={rows.map(([doc, days, reg, ot, rate], i) => {
          const h = (s: string) => {
            const [hh, mm] = s.split(/h |m/).map(Number);
            return hh + mm / 60;
          };
          const gross = Math.round(h(reg) * rate + h(ot) * rate * 1.5);
          const tds = Math.round(gross * 0.1);
          return [
            <MDoctor key="d" name={doc.name} initials={doc.initials} i={i} sub={doc.category} />,
            <span key="a" className={mono}>{days}</span>,
            <span key="b" className={mono}>{reg}</span>,
            <span key="c" className={mono}>{ot}</span>,
            <span key="e" className={mono}>{inr(rate)}</span>,
            <span key="f" className={cn(mono, "font-semibold")}>{inr(gross)}</span>,
            <span key="g" className={cn(mono, "text-[var(--red)]")}>−{inr(tds)}</span>,
            <span key="h" className={cn(mono, "font-semibold text-[var(--success-ink)]")}>{inr(gross - tds)}</span>,
          ];
        })}
      />
    </MApp>
  );
}

/* ------------------------------------------------------------------ */
/* Reports                                                             */
/* ------------------------------------------------------------------ */

export function ReportsScreen() {
  const bars: [typeof D.anjali, number, number][] = [
    [D.anjali, 144, 138],
    [D.aditya, 160, 163],
    [D.karthik, 150, 150],
    [D.fathima, 96, 92],
    [D.priya, 126, 121],
    [D.imran, 144, 152],
    [D.meera, 120, 101],
    [D.sana, 100, 82],
  ];
  const max = 170;
  return (
    <MApp active="Reports">
      <MPageHead
        title="Schedule vs. Actual"
        sub="Edappally · 1 – 31 October 2026"
        right={
          <>
            {["Scheduled Hours", "Attendance", "Overtime", "7th Day"].map((r) => (
              <span key={r} className="rounded-full border border-[var(--line)] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[var(--ink-soft)]">
                {r}
              </span>
            ))}
            <MButton>
              <Download className="size-4" /> Export
            </MButton>
          </>
        }
      />
      <div className="grid grid-cols-[1.5fr_1fr] gap-5">
        <MCard title="Hours by doctor" sub="Rostered against worked" right={<span className="flex gap-3 text-[11.5px] text-[var(--ink-soft)]"><span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-[#c9d6e8]" />Rostered</span><span className="flex items-center gap-1"><span className="size-2 rounded-sm bg-[var(--teal)]" />Worked</span></span>}>
          <div className="flex h-[440px] items-end gap-5 pt-6">
            {bars.map(([doc, s, a]) => (
              <div key={doc.name} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-[380px] w-full items-end justify-center gap-1.5">
                  <div className="w-1/3 rounded-t-[5px] bg-[#c9d6e8]" style={{ height: `${(s / max) * 100}%` }} />
                  <div className="w-1/3 rounded-t-[5px] bg-gradient-to-t from-[var(--teal)] to-[#3cc4b6]" style={{ height: `${(a / max) * 100}%` }} />
                </div>
                <MAvatar initials={doc.initials} i={0} size={26} />
              </div>
            ))}
          </div>
        </MCard>
        <MTable
          widths="1.6fr 0.8fr 0.8fr 0.7fr"
          head={["Doctor", "Rostered", "Worked", "Diff"]}
          rows={bars.map(([doc, s, a], i) => [
            <MDoctor key="d" name={doc.name} initials={doc.initials} i={i} />,
            <span key="s" className={mono}>{s}h</span>,
            <span key="a" className={mono}>{a}h</span>,
            <span key="x" className={cn(mono, a >= s ? "text-[var(--success-ink)]" : "text-[var(--red)]")}>
              {a >= s ? "+" : "−"}
              {Math.abs(a - s)}h
            </span>,
          ])}
        />
      </div>
    </MApp>
  );
}
