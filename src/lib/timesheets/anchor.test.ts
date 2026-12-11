import { describe, expect, it } from "vitest";

import { anchorNear, anchorTypedPair, scheduledWindow } from "./anchor";

const TZ = "Asia/Kolkata";
const iso = (d: Date | null) => d?.toISOString();
const minutes = (a: Date | null, b: Date | null) => (b!.getTime() - a!.getTime()) / 60_000;

describe("anchorTypedPair (BUG-06)", () => {
  it("puts an after-midnight arrival on an overnight shift on the next day", () => {
    const { actualIn, actualOut } = anchorTypedPair("00:30", "06:00", { shiftDate: "2026-03-10", start: "22:00", end: "06:00" }, TZ);
    expect(iso(actualIn)).toBe("2026-03-10T19:00:00.000Z"); // 11 Mar 00:30 IST
    expect(iso(actualOut)).toBe("2026-03-11T00:30:00.000Z"); // 11 Mar 06:00 IST
    expect(minutes(actualIn, actualOut)).toBe(330);
  });

  it("puts a just-early arrival for a midnight start on the evening before", () => {
    const { scheduledIn } = scheduledWindow("2026-03-10", "00:00", "08:00", TZ);
    const actualIn = anchorNear("23:50", scheduledIn, "2026-03-10", TZ);
    expect(minutes(actualIn, scheduledIn)).toBe(10);
  });

  it("keeps a normal day shift on its own day", () => {
    const { actualIn, actualOut } = anchorTypedPair("09:10", "17:05", { shiftDate: "2026-03-10", start: "09:00", end: "17:00" }, TZ);
    expect(iso(actualIn)).toBe("2026-03-10T03:40:00.000Z");
    expect(iso(actualOut)).toBe("2026-03-10T11:35:00.000Z");
  });

  it("rolls a check-out that lands before the check-in onto the next day", () => {
    const { actualIn, actualOut } = anchorTypedPair("18:00", "02:00", { shiftDate: "2026-03-10", start: "18:00", end: "23:00" }, TZ);
    expect(minutes(actualIn, actualOut)).toBe(480);
  });

  it("leaves blanks blank", () => {
    expect(anchorTypedPair(null, null, { shiftDate: "2026-03-10", start: "09:00", end: "17:00" }, TZ)).toEqual({
      actualIn: null,
      actualOut: null,
    });
  });
});
