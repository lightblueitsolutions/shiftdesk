"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

export type ExportDoctorRow = { fullName: string; time: string };

const SIZE = 1080;
const NAVY = "#1b4f8a";
const TEAL = "#19a99d";

/**
 * One square PNG for a branch's roster on a single day — spec §13. Built on
 * the Canvas API entirely client-side: no server route, no stored file, and
 * nothing to regenerate automatically. "Share" hands the image to the
 * device's native share sheet (WhatsApp included on phones that have it);
 * where the browser has no share-with-files support, only Download shows.
 */
async function renderCard(branchName: string, dayLabel: string, doctors: ExportDoctorRow[]): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported in this browser.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SIZE, SIZE);

  // Header band.
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, SIZE, 220);
  ctx.fillStyle = "#ffffff";
  ctx.font = "600 56px system-ui, -apple-system, sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("ShiftDesk", 64, 100);
  ctx.font = "400 30px system-ui, -apple-system, sans-serif";
  ctx.globalAlpha = 0.85;
  ctx.fillText("Every shift. Accounted for.", 64, 150);
  ctx.globalAlpha = 1;

  // Branch + date.
  ctx.fillStyle = "#1a1d23";
  ctx.font = "600 44px system-ui, -apple-system, sans-serif";
  wrapText(ctx, branchName, 64, 300, SIZE - 128, 50);
  ctx.fillStyle = TEAL;
  ctx.font = "500 32px system-ui, -apple-system, sans-serif";
  ctx.fillText(dayLabel, 64, 350);

  ctx.strokeStyle = "#e2e6ed";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 390);
  ctx.lineTo(SIZE - 64, 390);
  ctx.stroke();

  // Roster rows.
  let y = 450;
  const rowHeight = 68;
  const maxRows = Math.floor((SIZE - 100 - y) / rowHeight);
  const shown = doctors.slice(0, maxRows);
  for (const d of shown) {
    ctx.fillStyle = "#1a1d23";
    ctx.font = "500 34px system-ui, -apple-system, sans-serif";
    ctx.fillText(d.fullName, 64, y);
    ctx.fillStyle = "#4a5263";
    ctx.font = "400 30px system-ui, -apple-system, sans-serif";
    const timeWidth = ctx.measureText(d.time).width;
    ctx.fillText(d.time, SIZE - 64 - timeWidth, y);
    y += rowHeight;
  }
  if (doctors.length === 0) {
    ctx.fillStyle = "#8490a4";
    ctx.font = "400 32px system-ui, -apple-system, sans-serif";
    ctx.fillText("No one rostered.", 64, y);
  } else if (doctors.length > shown.length) {
    ctx.fillStyle = "#8490a4";
    ctx.font = "400 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(`+ ${doctors.length - shown.length} more`, 64, y);
  }

  ctx.fillStyle = "#8490a4";
  ctx.font = "400 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("shiftdesk.in", 64, SIZE - 48);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not create the image."))), "image/png");
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(" ");
  let line = "";
  let cursorY = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, cursorY);
}

export function ExportDayButton({
  branchName,
  dayLabel,
  fileLabel,
  doctors,
}: {
  branchName: string;
  dayLabel: string;
  fileLabel: string;
  doctors: ExportDoctorRow[];
}) {
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const blob = await renderCard(branchName, dayLabel, doctors);
      const file = new File([blob], `shiftdesk-${fileLabel}.png`, { type: "image/png" });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `${branchName} — ${dayLabel}` });
          return;
        } catch {
          // Share sheet dismissed or failed — fall back to a download below.
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      aria-label={`Export ${dayLabel} as an image`}
      title="Export this day as a shareable image"
      disabled={busy}
      onClick={run}
    >
      <Share2 className="size-3.5" />
    </Button>
  );
}
