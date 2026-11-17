"use client";

import { FileDown } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDay, formatTime } from "@/lib/dates";

export type PdfRow = {
  date: string;
  doctorId: string;
  doctorName: string;
  branchId: string | null;
  branchName: string | null;
  start: string | null;
  end: string | null;
  dayType: string;
  published: boolean;
};

const DAY: Record<string, string> = { weekly_off: "Weekly off", off_day: "Off", leave: "On leave" };

async function logoDataUrl(): Promise<string | null> {
  try {
    const blob = await (await fetch("/icons/icon-192.png")).blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Landscape PDF of the roster on screen, for one branch or one doctor. */
export function SchedulePdfButton({
  entityName,
  periodLabel,
  fileLabel,
  rows,
  branches,
  doctors,
}: {
  entityName: string;
  periodLabel: string;
  fileLabel: string;
  rows: PdfRow[];
  branches: { id: string; name: string }[];
  doctors: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"branch" | "doctor">("branch");
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "");
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const [{ jsPDF }, { autoTable }, logo] = await Promise.all([import("jspdf"), import("jspdf-autotable"), logoDataUrl()]);
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();

      const branch = branches.find((b) => b.id === branchId);
      const doctor = doctors.find((d) => d.id === doctorId);
      const picked = rows
        .filter((r) => (mode === "branch" ? r.branchId === branchId || (r.branchId === null && rows.some((x) => x.doctorId === r.doctorId && x.branchId === branchId)) : r.doctorId === doctorId))
        .sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? "").localeCompare(b.start ?? "") || a.doctorName.localeCompare(b.doctorName));

      if (logo) doc.addImage(logo, "PNG", 14, 10, 10, 10);
      doc.setFont("helvetica", "bold").setFontSize(15).setTextColor(27, 79, 138).text("ShiftDesk", logo ? 27 : 14, 17);
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(110).text(entityName, pageW - 14, 13, { align: "right" });
      doc.setFontSize(8).text(`Generated ${new Date().toLocaleString("en-IN")}`, pageW - 14, 17, { align: "right" });
      doc
        .setFont("helvetica", "bold")
        .setFontSize(12)
        .setTextColor(20)
        .text(mode === "branch" ? `Branch: ${branch?.name ?? ""}` : `Doctor: ${doctor?.name ?? ""}`, 14, 28);
      doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(90).text(periodLabel, 14, 33);

      autoTable(doc, {
        startY: 38,
        head: [mode === "branch" ? ["Date", "Doctor", "Shift", "Status"] : ["Date", "Branch", "Shift", "Status"]],
        body: picked.map((r) => [
          formatDay(r.date),
          mode === "branch" ? r.doctorName : (r.branchName ?? "—"),
          r.dayType === "working" ? `${formatTime(r.start)} – ${formatTime(r.end)}` : (DAY[r.dayType] ?? r.dayType),
          r.published ? "Published" : "Draft",
        ]),
        styles: { fontSize: 9, cellPadding: 2 },
        headStyles: { fillColor: [27, 79, 138] },
        alternateRowStyles: { fillColor: [245, 247, 250] },
        margin: { left: 14, right: 14 },
      });
      if (!picked.length) doc.setFontSize(10).text("Nothing rostered in this period.", 14, 50);

      const who = mode === "branch" ? (branch?.name ?? "branch") : (doctor?.name ?? "doctor");
      doc.save(`ShiftDesk ${who} ${fileLabel}.pdf`.replace(/[^\w .-]+/g, ""));
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <FileDown />
        Download PDF
      </Button>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label="Download schedule PDF" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-5 shadow-lg">
            <div>
              <h2 className="font-heading text-lg font-semibold">Download schedule PDF</h2>
              <p className="mt-1 text-sm text-muted-foreground">{periodLabel}, landscape.</p>
            </div>
            <div className="flex gap-2">
              <Button type="button" variant={mode === "branch" ? "default" : "outline"} onClick={() => setMode("branch")} className="flex-1">
                For a branch
              </Button>
              <Button type="button" variant={mode === "doctor" ? "default" : "outline"} onClick={() => setMode("doctor")} className="flex-1">
                For a doctor
              </Button>
            </div>
            {mode === "branch" ? (
              <Select aria-label="Branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Select aria-label="Doctor" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="button" onClick={download} disabled={busy}>
                {busy ? "Preparing…" : "Download"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
