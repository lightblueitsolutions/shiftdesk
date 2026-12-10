"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { DayDetailButton } from "@/components/schedule/day-detail-button";
import { ShiftRemoveButton } from "@/components/schedule/shift-remove-button";
import { formatDayWithWeekday, formatTime } from "@/lib/dates";
import { dropAssignAction } from "@/lib/schedule/actions";
import type { BranchOption, DayType, RosterDoctor, ShiftCell } from "@/lib/schedule/data";
import type { PresetDay } from "@/lib/schedule/presets";
import { cn } from "@/lib/utils";

export type Lane = { id: string; name: string; days: PresetDay[] };

/**
 * The week editor: default-shift lanes down the rows, days across the top,
 * and a doctor tray to drag (or tap, then tap a cell) onto one. Every drop
 * goes through `dropAssignAction` — the same checks and the same drafts the
 * old "Add shift" form used, just placed differently.
 */
export function WeekBoard({
  days,
  today,
  branchId,
  branches,
  lanes,
  doctors,
  shifts,
  here,
  canManage,
}: {
  days: string[];
  today: string;
  branchId: string;
  branches: BranchOption[];
  lanes: Lane[];
  doctors: RosterDoctor[];
  shifts: ShiftCell[];
  here: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<RosterDoctor | null>(null);
  const [drag, setDrag] = useState<{ name: string; x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmNeeded, setConfirmNeeded] = useState<{ doctorId: string; date: string; start: string; end: string; message: string } | null>(
    null,
  );
  const [extraCustom, setExtraCustom] = useState<string[]>([]);
  const dragInfo = useRef<{ x: number; y: number; doctor: RosterDoctor } | null>(null);
  const moved = useRef(false);

  const byCell = useMemo(() => {
    const m = new Map<string, ShiftCell[]>();
    for (const s of shifts) m.set(`${s.doctorId}|${s.date}`, [...(m.get(`${s.doctorId}|${s.date}`) ?? []), s]);
    return m;
  }, [shifts]);

  // Per day index, the "start|end" keys a named lane already covers that day.
  const laneTimesByDay = useMemo(
    () => days.map((_, i) => new Set(lanes.filter((l) => !l.days[i]?.off).map((l) => `${l.days[i].start}|${l.days[i].end}`))),
    [days, lanes],
  );

  const derivedCustom = useMemo(() => {
    const set = new Set<string>();
    for (const s of shifts) {
      if (s.dayType !== "working" || !s.start || !s.end) continue;
      const i = days.indexOf(s.date);
      if (i < 0 || laneTimesByDay[i]?.has(`${s.start}|${s.end}`)) continue;
      set.add(`${s.start}|${s.end}`);
    }
    return [...set].sort();
  }, [shifts, days, laneTimesByDay]);

  const customTimes = useMemo(() => [...new Set([...derivedCustom, ...extraCustom])].sort(), [derivedCustom, extraCustom]);

  const onCall = doctors.filter((d) => d.category === "on_call");
  const permanent = doctors.filter((d) => d.category === "permanent");

  async function assign(doctorId: string, date: string, start: string, end: string, confirmSame = false) {
    setBusy(true);
    setToast(null);
    const result = await dropAssignAction({ doctorId, date, branchId, start, end, confirmSame });
    setBusy(false);
    if (result.ok) {
      setToast("Saved as a draft.");
      router.refresh();
    } else if (result.confirm === "same-shift") {
      setConfirmNeeded({ doctorId, date, start, end, message: result.error });
    } else {
      setToast(result.error);
    }
  }

  function cellUnder(x: number, y: number): { date: string; start: string; end: string } | null {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
    if (!el) return null;
    const { date, start, end } = el.dataset;
    return date && start && end ? { date, start, end } : null;
  }

  function onChipPointerDown(doctor: RosterDoctor, e: React.PointerEvent) {
    if (busy || !canManage) return;
    dragInfo.current = { x: e.clientX, y: e.clientY, doctor };
    moved.current = false;
    const move = (ev: PointerEvent) => {
      if (!dragInfo.current) return;
      const dx = ev.clientX - dragInfo.current.x;
      const dy = ev.clientY - dragInfo.current.y;
      if (!moved.current && Math.hypot(dx, dy) > 6) moved.current = true;
      if (moved.current) setDrag({ name: dragInfo.current.doctor.fullName, x: ev.clientX, y: ev.clientY });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const info = dragInfo.current;
      dragInfo.current = null;
      setDrag(null);
      if (!info) return;
      if (moved.current) {
        const cell = cellUnder(ev.clientX, ev.clientY);
        if (cell) assign(info.doctor.id, cell.date, cell.start, cell.end);
      } else {
        setSelected((cur) => (cur?.id === info.doctor.id ? null : info.doctor));
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function onCellActivate(date: string, start: string, end: string) {
    if (!selected || busy) return;
    const doctor = selected;
    setSelected(null);
    assign(doctor.id, date, start, end);
  }

  function editHref(doctorId: string, date: string, shiftId?: string) {
    const id = shiftId ? `&id=${shiftId}` : "";
    return `/app/schedule/shift?doctor=${doctorId}&date=${date}${id}&returnTo=${encodeURIComponent(here)}`;
  }

  function Chip({ doctor }: { doctor: RosterDoctor }) {
    const isSelected = selected?.id === doctor.id;
    return (
      <div
        role="button"
        tabIndex={0}
        onPointerDown={(e) => onChipPointerDown(doctor, e)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSelected((cur) => (cur?.id === doctor.id ? null : doctor));
          }
        }}
        aria-pressed={isSelected}
        className={cn(
          "cursor-grab touch-none select-none rounded-full border px-3 py-1.5 text-sm font-medium transition active:cursor-grabbing",
          isSelected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60",
          !canManage && "cursor-default opacity-80",
        )}
      >
        {doctor.fullName}
      </div>
    );
  }

  function Cell({ date, start, end }: { date: string; start: string; end: string }) {
    const placed = shifts.filter((s) => s.date === date && s.dayType === "working" && s.start === start && s.end === end);
    const droppable = canManage && doctors.length > 0;
    return (
      <td
        data-cell={droppable ? "" : undefined}
        data-date={droppable ? date : undefined}
        data-start={droppable ? start : undefined}
        data-end={droppable ? end : undefined}
        onClick={() => droppable && onCellActivate(date, start, end)}
        className={cn(
          "min-w-28 border-r px-1.5 py-1.5 align-top last:border-r-0",
          date === today && "bg-primary/5",
          droppable && selected && "cursor-pointer bg-secondary/40",
        )}
      >
        <div className="flex flex-col gap-1">
          {placed.map((s) => (
            <div key={s.id} className="group relative">
              <Link
                href={canManage ? editHref(s.doctorId, s.date, s.id) : "#"}
                onClick={(e) => !canManage && e.preventDefault()}
                className={cn(
                  "block rounded border px-2 py-1 pr-6 text-xs leading-tight transition",
                  s.published ? "border-solid" : "border-dashed",
                  "border-primary/40 bg-primary/5",
                  canManage && "hover:border-primary",
                )}
                title={s.published ? "Published" : "Draft"}
              >
                {doctors.find((d) => d.id === s.doctorId)?.fullName ?? "—"}
              </Link>
              {canManage ? <ShiftRemoveButton shiftId={s.id} label="Remove this shift" /> : null}
            </div>
          ))}
        </div>
      </td>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border bg-card p-3">
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          {canManage ? "Drag a doctor onto a cell below, or tap one then tap a cell." : "Doctors on the roster this week."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-xs font-semibold text-muted-foreground">On-call</div>
            <div className="flex flex-wrap gap-1.5">
              {onCall.length ? onCall.map((d) => <Chip key={d.id} doctor={d} />) : <span className="text-xs text-muted-foreground">None</span>}
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-xs font-semibold text-muted-foreground">Permanent</div>
            <div className="flex flex-wrap gap-1.5">
              {permanent.length ? (
                permanent.map((d) => <Chip key={d.id} doctor={d} />)
              ) : (
                <span className="text-xs text-muted-foreground">None</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[960px] border-collapse text-sm">
          <thead>
            <tr className="border-b bg-muted/40">
              <th scope="col" className="sticky left-0 z-10 w-40 bg-muted/40 px-3 py-2 text-left font-medium">
                Default shift
              </th>
              {days.map((d) => (
                <th key={d} scope="col" className={cn("border-r px-2 py-2 text-left font-medium last:border-r-0", d === today && "text-primary")}>
                  <span className="flex items-center gap-1">
                    {formatDayWithWeekday(d)}
                    {canManage ? (
                      <DayDetailButton
                        date={d}
                        branches={branches}
                        lockedBranchId={branchId}
                        doctors={doctors}
                        shifts={shifts.filter((s) => s.date === d)}
                        canManage={canManage}
                        returnTo={here}
                      />
                    ) : null}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lanes.map((lane) => (
              <tr key={lane.id} className="border-b last:border-0">
                <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left align-top font-normal">
                  <div className="font-medium">{lane.name}</div>
                </th>
                {days.map((d, i) => {
                  const ld = lane.days[i];
                  if (!ld || ld.off) {
                    return (
                      <td key={d} className="min-w-28 border-r px-1.5 py-1.5 text-center text-xs text-muted-foreground last:border-r-0">
                        —
                      </td>
                    );
                  }
                  return <Cell key={d} date={d} start={ld.start} end={ld.end} />;
                })}
              </tr>
            ))}

            {customTimes.map((key) => {
              const [start, end] = key.split("|");
              const isExtra = !derivedCustom.includes(key);
              return (
                <tr key={key} className="border-b bg-[var(--amber-bg)]/30 last:border-0">
                  <th scope="row" className="sticky left-0 z-10 bg-card px-3 py-2 text-left align-top font-normal">
                    <div className="font-medium">Custom</div>
                    <div className="text-xs text-muted-foreground">
                      {formatTime(start)} – {formatTime(end)}
                    </div>
                    {isExtra ? (
                      <button
                        type="button"
                        onClick={() => setExtraCustom((c) => c.filter((k) => k !== key))}
                        className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      >
                        Remove
                      </button>
                    ) : null}
                  </th>
                  {days.map((d) => (
                    <Cell key={d} date={d} start={start} end={end} />
                  ))}
                </tr>
              );
            })}

            <tr>
              <td colSpan={days.length + 1} className="px-3 py-2">
                {canManage ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setExtraCustom((c) => [...c, `09:00|17:00`])}
                  >
                    + Add a custom shift
                  </Button>
                ) : null}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <OffRow days={days} today={today} doctors={doctors} byCell={byCell} canManage={canManage} editHref={editHref} />

      {toast ? (
        <p role="status" className="rounded-md bg-primary/10 px-3 py-2 text-sm text-primary">
          {toast}
        </p>
      ) : null}

      {drag ? (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary bg-card px-3 py-1.5 text-sm font-medium shadow-lg"
          style={{ left: drag.x, top: drag.y }}
        >
          {drag.name}
        </div>
      ) : null}

      {confirmNeeded ? (
        <div role="dialog" aria-modal="true" aria-label="Same shift already taken" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl border bg-card p-5 shadow-lg">
            <h2 className="font-heading text-lg font-semibold">This shift already has a doctor</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{confirmNeeded.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmNeeded(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const c = confirmNeeded;
                  setConfirmNeeded(null);
                  assign(c.doctorId, c.date, c.start, c.end, true);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function OffRow({
  days,
  today,
  doctors,
  byCell,
  canManage,
  editHref,
}: {
  days: string[];
  today: string;
  doctors: RosterDoctor[];
  byCell: Map<string, ShiftCell[]>;
  canManage: boolean;
  editHref: (doctorId: string, date: string, shiftId?: string) => string;
}) {
  const hasAny = days.some((d) => doctors.some((doc) => (byCell.get(`${doc.id}|${d}`) ?? []).some((s) => s.dayType !== "working")));
  if (!hasAny) return null;
  const label: Record<DayType, string> = { working: "", weekly_off: "Weekly off", off_day: "Off", leave: "On leave" };
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[960px] border-collapse text-sm">
        <tbody>
          <tr>
            <th scope="row" className="sticky left-0 z-10 w-40 bg-card px-3 py-2 text-left align-top font-normal text-muted-foreground">
              Off · leave
            </th>
            {days.map((d) => {
              const entries = doctors
                .flatMap((doc) => (byCell.get(`${doc.id}|${d}`) ?? []).filter((s) => s.dayType !== "working").map((s) => ({ doc, s })))
                .filter(({ s }) => s.dayType !== "working");
              return (
                <td key={d} className={cn("min-w-28 border-r px-1.5 py-1.5 align-top last:border-r-0", d === today && "bg-primary/5")}>
                  <div className="flex flex-col gap-1">
                    {entries.map(({ doc, s }) => (
                      <Link
                        key={s.id}
                        href={canManage ? editHref(doc.id, s.date, s.id) : "#"}
                        onClick={(e) => !canManage && e.preventDefault()}
                        className={cn(
                          "block rounded border px-2 py-1 text-xs leading-tight",
                          s.dayType === "leave" ? "border-amber-400/60 bg-amber-50 dark:bg-amber-950/30" : "bg-muted/40",
                        )}
                      >
                        {doc.fullName} · {label[s.dayType]}
                      </Link>
                    ))}
                  </div>
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
