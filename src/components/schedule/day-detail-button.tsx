"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Maximize2, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ShiftRemoveButton } from "@/components/schedule/shift-remove-button";
import { formatDayWithWeekday, formatTime } from "@/lib/dates";
import { dropAssignAction } from "@/lib/schedule/actions";
import type { BranchOption, RosterDoctor, ShiftCell } from "@/lib/schedule/data";

const LABEL: Record<Exclude<ShiftCell["dayType"], "working">, string> = {
  weekly_off: "Weekly off",
  off_day: "Off",
  leave: "On leave",
};

/**
 * The "enlarge this day" control Ibrahim asked for: a button on the day's
 * header that opens every doctor rostered that day in one place — managed
 * (removed or added to) without leaving the week it came from.
 */
export function DayDetailButton({
  date,
  branches,
  lockedBranchId,
  doctors,
  shifts,
  canManage,
  returnTo,
}: {
  date: string;
  branches: BranchOption[];
  lockedBranchId: string | null;
  doctors: RosterDoctor[];
  shifts: ShiftCell[];
  canManage: boolean;
  returnTo: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState(lockedBranchId ?? branches[0]?.id ?? "");
  const [doctorId, setDoctorId] = useState("");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("17:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmNeeded, setConfirmNeeded] = useState<string | null>(null);

  const byDoctor = new Map<string, ShiftCell[]>();
  for (const s of shifts) byDoctor.set(s.doctorId, [...(byDoctor.get(s.doctorId) ?? []), s]);
  const rostered = doctors.filter((d) => byDoctor.has(d.id));

  async function add(confirmSame: boolean) {
    const effectiveBranch = lockedBranchId ?? branchId;
    if (!doctorId || !effectiveBranch) return;
    setBusy(true);
    setError(null);
    const result = await dropAssignAction({ doctorId, date, branchId: effectiveBranch, start, end, confirmSame });
    setBusy(false);
    if (result.ok) {
      setDoctorId("");
      setConfirmNeeded(null);
      router.refresh();
    } else if (result.confirm === "same-shift") {
      setConfirmNeeded(result.error);
    } else {
      setError(result.error);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Expand ${formatDayWithWeekday(date)}`}
        title="Expand this day"
        className="rounded p-0.5 text-muted-foreground opacity-70 transition hover:bg-secondary hover:opacity-100"
      >
        <Maximize2 className="size-3.5" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${formatDayWithWeekday(date)} detail`}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-xl border bg-card p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg font-semibold">{formatDayWithWeekday(date)}</h2>
              <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                Close
              </Button>
            </div>

            <div className="flex flex-col gap-2">
              {rostered.length === 0 ? (
                <p className="text-sm text-muted-foreground">No one is rostered this day yet.</p>
              ) : (
                rostered.map((d) =>
                  (byDoctor.get(d.id) ?? []).map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                      <div>
                        <div className="font-medium">{d.fullName}</div>
                        <div className="text-xs text-muted-foreground">
                          {s.dayType === "working"
                            ? `${s.branchName ?? ""} · ${formatTime(s.start)} – ${formatTime(s.end)}${s.published ? "" : " · draft"}`
                            : LABEL[s.dayType]}
                        </div>
                      </div>
                      {canManage && s.dayType === "working" ? (
                        <div className="flex items-center gap-1.5">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/app/schedule/shift?doctor=${d.id}&date=${date}&id=${s.id}&returnTo=${encodeURIComponent(returnTo)}`}>
                              Edit
                            </Link>
                          </Button>
                          <ShiftRemoveButton shiftId={s.id} label={`Remove ${d.fullName}'s shift`} variant="inline" />
                        </div>
                      ) : null}
                    </div>
                  )),
                )
              )}
            </div>

            {canManage ? (
              <div className="flex flex-col gap-3 rounded-md border border-dashed p-3">
                <span className="text-sm font-medium">Add a doctor</span>
                {error ? <p className="text-sm text-destructive">{error}</p> : null}
                <div className="grid grid-cols-2 gap-2">
                  <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} disabled={busy} className="col-span-2">
                    <option value="">Choose a doctor</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName}
                      </option>
                    ))}
                  </Select>
                  {!lockedBranchId && branches.length > 1 ? (
                    <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} disabled={busy} className="col-span-2">
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                  ) : null}
                  <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} disabled={busy} />
                  <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} disabled={busy} />
                </div>
                <Button type="button" onClick={() => add(false)} disabled={busy || !doctorId}>
                  <Plus />
                  {busy ? "Adding…" : "Add"}
                </Button>
              </div>
            ) : null}
          </div>

          {confirmNeeded ? (
            <div role="dialog" aria-modal="true" className="fixed inset-0 z-[95] flex items-center justify-center bg-black/40 p-4" onClick={() => setConfirmNeeded(null)}>
              <div className="w-full max-w-sm rounded-xl border bg-card p-5 shadow-lg" onClick={(e) => e.stopPropagation()}>
                <h3 className="font-heading text-base font-semibold">This shift already has a doctor</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{confirmNeeded}</p>
                <div className="mt-4 flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setConfirmNeeded(null)}>
                    Cancel
                  </Button>
                  <Button type="button" onClick={() => add(true)}>
                    Confirm
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
