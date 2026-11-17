"use client";

import { FileDown } from "lucide-react";
import type { RowInput } from "jspdf-autotable";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { addDays, formatTime, weekStartOf } from "@/lib/dates";
import { getExportDataAction, type ExportBranch, type ExportData, type ExportRow } from "@/lib/schedule/export-actions";

const NAVY: [number, number, number] = [27, 79, 138];
const NAVY_HEX = "#1b4f8a";
const TEAL_HEX = "#19a99d";
const DAY_TYPE: Record<string, string> = { weekly_off: "Weekly off", off_day: "Off", leave: "On leave" };

type Period = "today" | "tomorrow" | "week" | "next-week" | "month" | "next-month" | "custom";
const PERIODS: { value: Period; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "week", label: "Current week" },
  { value: "next-week", label: "Upcoming week" },
  { value: "month", label: "Current month" },
  { value: "next-month", label: "Next month" },
  { value: "custom", label: "Custom dates" },
];

function monthBounds(today: string, offset: number): [string, string] {
  const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + offset);
  const first = d.toISOString().slice(0, 10);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return [first, addDays(d.toISOString().slice(0, 10), -1)];
}

function rangeOf(p: Period, today: string, from: string, to: string): [string, string] {
  const sun = weekStartOf(today);
  switch (p) {
    case "today":
      return [today, today];
    case "tomorrow":
      return [addDays(today, 1), addDays(today, 1)];
    case "week":
      return [sun, addDays(sun, 6)];
    case "next-week":
      return [addDays(sun, 7), addDays(sun, 13)];
    case "month":
      return monthBounds(today, 0);
    case "next-month":
      return monthBounds(today, 1);
    default:
      return [from, to || from];
  }
}

const longDay = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDay = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const timeOf = (r: ExportRow) => (r.dayType === "working" ? `${formatTime(r.start)} – ${formatTime(r.end)}` : "");
const shiftOf = (r: ExportRow) => (r.dayType === "working" ? (r.shiftName ?? "Custom shift") : (DAY_TYPE[r.dayType] ?? r.dayType));
const branchLabel = (b: ExportBranch | undefined) => (b ? `${b.fullName || b.name}${b.code ? ` (Branch ID: ${b.code})` : ""}` : "—");
const stamp = () => new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const safeFile = (s: string) => s.replace(/[^\w .-]+/g, "").replace(/\s+/g, " ").trim();

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/icons/icon-192.png";
  });
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Text cut to `max` pixels with an ellipsis. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

/** One day as a clean 1080 × 1080 PNG. */
async function renderPng(data: ExportData): Promise<Blob> {
  const S = 1080;
  const M = 72;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported in this browser.");
  const font = (w: number, px: number) => `${w} ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  const branchById = new Map(data.branches.map((b) => [b.id, b]));
  const logo = await loadLogo();

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, S, S);

  // Header band: logo, product name, organisation.
  ctx.fillStyle = NAVY_HEX;
  ctx.fillRect(0, 0, S, 170);
  if (logo) ctx.drawImage(logo, M, 41, 88, 88);
  const tx = logo ? M + 112 : M;
  ctx.fillStyle = "#ffffff";
  ctx.font = font(700, 50);
  ctx.fillText("ShiftDesk", tx, 98);
  ctx.globalAlpha = 0.85;
  ctx.font = font(400, 26);
  ctx.fillText(fit(ctx, data.entityName, S - tx - M), tx, 136);
  ctx.globalAlpha = 1;

  // Who and where.
  const mainBranch = data.mode === "branch" ? data.branches[0] : branchById.get(data.rows.find((r) => r.branchId)?.branchId ?? "");
  ctx.fillStyle = NAVY_HEX;
  ctx.font = font(700, 50);
  ctx.fillText(fit(ctx, data.mode === "branch" ? mainBranch?.fullName || mainBranch?.name || "" : (data.doctorName ?? ""), S - 2 * M), M, 252);
  ctx.fillStyle = "#475569";
  ctx.font = font(500, 28);
  const sub =
    data.mode === "branch"
      ? [mainBranch?.code ? `Branch ID: ${mainBranch.code}` : null, mainBranch?.location].filter(Boolean).join("  ·  ")
      : mainBranch
        ? branchLabel(mainBranch)
        : "";
  if (sub) ctx.fillText(fit(ctx, sub, S - 2 * M), M, 298);
  if (data.mode === "doctor" && mainBranch?.location) {
    ctx.font = font(400, 26);
    ctx.fillText(fit(ctx, mainBranch.location, S - 2 * M), M, 338);
  }

  // Date pill.
  ctx.font = font(600, 32);
  const dateText = longDay(data.from);
  const pw = ctx.measureText(dateText).width + 56;
  ctx.fillStyle = TEAL_HEX;
  ctx.beginPath();
  ctx.roundRect(M, 372, pw, 64, 32);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(dateText, M + 28, 415);

  // Rows.
  const top = 476;
  const bottom = 960;
  const rows = data.rows;
  const MAX = 9;
  const shown = rows.slice(0, rows.length > MAX ? MAX - 1 : MAX);
  const slots = Math.max(1, shown.length + (rows.length > shown.length ? 1 : 0));
  const rowH = Math.max(52, Math.min(112, (bottom - top) / slots));
  const twoLine = rowH >= 88;
  if (!rows.length) {
    ctx.fillStyle = "#64748b";
    ctx.font = font(500, 34);
    ctx.fillText(data.mode === "branch" ? "No shifts rostered on this day." : "Not rostered on this day.", M, top + 70);
  }
  shown.forEach((r, i) => {
    const y = top + i * rowH;
    ctx.fillStyle = i % 2 ? "#ffffff" : "#f1f5f9";
    ctx.beginPath();
    ctx.roundRect(M - 16, y + 4, S - 2 * M + 32, rowH - 8, 14);
    ctx.fill();
    const who = data.mode === "branch" ? r.doctorName : r.branchId ? branchLabel(branchById.get(r.branchId)) : shiftOf(r);
    const time = timeOf(r);
    ctx.font = font(600, twoLine ? 32 : 26);
    const timeW = time ? ctx.measureText(time).width : 0;
    const room = S - 2 * M - timeW - 40;
    ctx.fillStyle = "#0f172a";
    if (twoLine) {
      ctx.fillText(fit(ctx, who, room), M + 8, y + rowH / 2 - 4);
      ctx.fillStyle = TEAL_HEX;
      ctx.font = font(500, 26);
      ctx.fillText(fit(ctx, `${shiftOf(r)}${r.published ? "" : "  ·  Draft"}`, room), M + 8, y + rowH / 2 + 30);
    } else {
      ctx.fillText(fit(ctx, `${who}  ·  ${shiftOf(r)}${r.published ? "" : " (draft)"}`, room), M + 8, y + rowH / 2 + 9);
    }
    if (time) {
      ctx.fillStyle = NAVY_HEX;
      ctx.font = font(600, twoLine ? 32 : 26);
      ctx.fillText(time, S - M - timeW - 8, y + rowH / 2 + (twoLine ? 12 : 9));
    }
  });
  if (rows.length > shown.length) {
    ctx.fillStyle = "#64748b";
    ctx.font = font(500, 26);
    ctx.fillText(`+ ${rows.length - shown.length} more. Download a PDF for the full list.`, M, top + shown.length * rowH + rowH / 2 + 9);
  }

  // Footer.
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(M, 982, S - 2 * M, 2);
  ctx.fillStyle = "#64748b";
  ctx.font = font(400, 24);
  ctx.fillText(fit(ctx, `Generated by ${data.generatedBy}`, 640), M, 1028);
  const st = stamp();
  ctx.fillText(st, S - M - ctx.measureText(st).width, 1028);

  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not create the image."))), "image/png"));
}

function logoDataUrl(img: HTMLImageElement | null): string | null {
  if (!img) return null;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  c.getContext("2d")?.drawImage(img, 0, 0);
  return c.toDataURL("image/png");
}

/** A date range as a landscape A4 PDF, with every day of the range shown. */
async function renderPdf(data: ExportData): Promise<Blob> {
  const [{ jsPDF }, { autoTable }, img] = await Promise.all([import("jspdf"), import("jspdf-autotable"), loadLogo()]);
  const logo = logoDataUrl(img);
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const branchById = new Map(data.branches.map((b) => [b.id, b]));
  const days: string[] = [];
  for (let d = data.from; d <= data.to; d = addDays(d, 1)) days.push(d);
  const byDate = new Map<string, ExportRow[]>();
  for (const r of data.rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  const isSunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0;
  const SUNDAY: [number, number, number] = [254, 243, 199];

  // Header.
  if (logo) doc.addImage(logo, "PNG", 14, 10, 11, 11);
  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...NAVY).text("ShiftDesk", logo ? 28 : 14, 18);
  doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(100).text(data.entityName, W - 14, 13, { align: "right" });
  doc.text(`Generated by ${data.generatedBy}`, W - 14, 17.5, { align: "right" });
  doc.text(stamp(), W - 14, 22, { align: "right" });

  const branch = data.branches[0];
  const title = data.mode === "branch" ? branchLabel(branch) : (data.doctorName ?? "");
  doc.setFont("helvetica", "bold").setFontSize(14).setTextColor(20).text(title, 14, 32);
  const lines = [
    data.mode === "branch" && branch?.location ? `Location: ${branch.location}` : null,
    `Period: ${shortDay(data.from)} – ${shortDay(data.to)}  (${days.length} days)`,
  ].filter((l): l is string => !!l);
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(80);
  lines.forEach((l, i) => doc.text(l, 14, 38 + i * 5));
  const startY = 38 + lines.length * 5;
  const muted = { textColor: [140, 140, 140] as [number, number, number], fontStyle: "italic" as const };
  const cellPadding = { top: 1.8, bottom: 1.8, left: 3, right: 3 };

  if (data.mode === "branch") {
    // A bold band per date, then that day's doctors: easy to scan a whole month.
    const body: RowInput[] = days.flatMap((d): RowInput[] => {
      const rows = byDate.get(d) ?? [];
      return [
        [
          {
            content: `${shortDay(d)}   ·   ${rows.length} doctor${rows.length === 1 ? "" : "s"}`,
            colSpan: 4,
            styles: { fillColor: isSunday(d) ? SUNDAY : ([226, 236, 248] as [number, number, number]), textColor: NAVY, fontStyle: "bold" as const, fontSize: 10.5 },
          },
        ],
        ...(rows.length
          ? rows.map((r) => [r.doctorName, shiftOf(r), timeOf(r), r.published ? "Published" : "Draft"])
          : [[{ content: "No shifts rostered", colSpan: 4, styles: muted }]]),
      ];
    });
    autoTable(doc, {
      startY,
      head: [["Doctor", "Shift", "Time", "Status"]],
      body,
      styles: { fontSize: 9.5, cellPadding },
      headStyles: { fillColor: NAVY },
      columnStyles: { 0: { cellWidth: 95, fontStyle: "bold" }, 1: { cellWidth: 70 }, 2: { cellWidth: 60 } },
      showHead: "everyPage",
      margin: { left: 14, right: 14, bottom: 14 },
    });
  } else {
    const body: RowInput[] = days.flatMap((d): RowInput[] => {
      const rows = byDate.get(d) ?? [];
      const dateCell = { content: shortDay(d), styles: { fontStyle: "bold" as const, ...(isSunday(d) ? { fillColor: SUNDAY } : {}) } };
      if (!rows.length) return [[dateCell, { content: "Not rostered", colSpan: 5, styles: muted }]];
      return rows.map((r, i) => {
        const b = r.branchId ? branchById.get(r.branchId) : undefined;
        return [
          i === 0 ? dateCell : "",
          shiftOf(r),
          timeOf(r),
          b ? `${b.fullName || b.name}${b.code ? `\nBranch ID: ${b.code}` : ""}` : "",
          b?.location ?? "",
          r.published ? "Published" : "Draft",
        ];
      });
    });
    autoTable(doc, {
      startY,
      head: [["Date", "Shift", "Time", "Branch", "Location", "Status"]],
      body,
      styles: { fontSize: 9.5, cellPadding, valign: "middle" },
      headStyles: { fillColor: NAVY },
      columnStyles: { 0: { cellWidth: 42 }, 1: { cellWidth: 42 }, 2: { cellWidth: 42 }, 3: { cellWidth: 62 }, 5: { cellWidth: 24 } },
      showHead: "everyPage",
      margin: { left: 14, right: 14, bottom: 14 },
    });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(130);
    doc.text(`ShiftDesk · Generated by ${data.generatedBy}`, 14, H - 7);
    doc.text(`Page ${i} of ${pages}`, W - 14, H - 7, { align: "right" });
  }
  return doc.output("blob");
}

/**
 * Schedule export: pick a period, then a branch or a doctor. One day comes
 * out as a square PNG; anything longer as a landscape PDF.
 */
export function ScheduleExportButton({
  today,
  branches,
  doctors,
  defaultBranchId,
}: {
  today: string;
  branches: { id: string; name: string }[];
  doctors: { id: string; name: string }[];
  defaultBranchId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<Period>("week");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [mode, setMode] = useState<"branch" | "doctor">("branch");
  const [branchId, setBranchId] = useState(defaultBranchId ?? branches[0]?.id ?? "");
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [rFrom, rTo] = rangeOf(period, today, from, to);
  const single = rFrom === rTo;

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const res = await getExportDataAction(rFrom, rTo, mode, mode === "branch" ? branchId : doctorId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const who = mode === "branch" ? (branches.find((b) => b.id === branchId)?.name ?? "branch") : (doctors.find((d) => d.id === doctorId)?.name ?? "doctor");
      if (single) save(await renderPng(res.data), safeFile(`ShiftDesk ${who} ${rFrom}.png`));
      else save(await renderPdf(res.data), safeFile(`ShiftDesk ${who} ${rFrom} to ${rTo}.pdf`));
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the file.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <FileDown />
        Download
      </Button>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label="Download schedule" className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-full w-full max-w-md flex-col gap-4 overflow-y-auto rounded-xl border bg-card p-5 shadow-lg">
            <div>
              <h2 className="font-heading text-lg font-semibold">Download schedule</h2>
              <p className="mt-1 text-sm text-muted-foreground">One day downloads as a square image (PNG). More than one day downloads as a landscape PDF.</p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">1. Period</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PERIODS.map((p) => (
                  <Button key={p.value} type="button" size="sm" variant={period === p.value ? "default" : "outline"} onClick={() => setPeriod(p.value)}>
                    {p.label}
                  </Button>
                ))}
              </div>
              {period === "custom" ? (
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    From
                    <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    To
                    <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
                  </label>
                </div>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {single ? shortDay(rFrom) : `${shortDay(rFrom)} – ${shortDay(rTo)}`} · {single ? "PNG image" : "PDF"}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">2. For</span>
              <div className="flex gap-2">
                <Button type="button" variant={mode === "branch" ? "default" : "outline"} onClick={() => setMode("branch")} className="flex-1">
                  A branch
                </Button>
                <Button type="button" variant={mode === "doctor" ? "default" : "outline"} onClick={() => setMode("doctor")} className="flex-1">
                  A doctor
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
            </div>

            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </Button>
              <Button type="button" onClick={download} disabled={busy || (mode === "branch" ? !branchId : !doctorId)}>
                {busy ? "Preparing…" : single ? "Download PNG" : "Download PDF"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
