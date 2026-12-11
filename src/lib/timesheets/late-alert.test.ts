import { describe, expect, it } from "vitest";

import { isNewLateCheckIn } from "./late-alert";

const at = new Date("2026-12-11T04:00:00Z");

describe("isNewLateCheckIn (BUG-18)", () => {
  it("alerts on the save that creates a late check-in", () => {
    expect(isNewLateCheckIn({ previousActualIn: null, newActualIn: at, lateMinutes: 20 })).toBe(true);
  });
  it("does not alert again at check-out or on a correction", () => {
    expect(isNewLateCheckIn({ previousActualIn: at.toISOString(), newActualIn: at, lateMinutes: 20 })).toBe(false);
  });
  it("does not alert for an on-time check-in", () => {
    expect(isNewLateCheckIn({ previousActualIn: null, newActualIn: at, lateMinutes: 0 })).toBe(false);
  });
  it("does not alert when there is still no check-in", () => {
    expect(isNewLateCheckIn({ previousActualIn: null, newActualIn: null, lateMinutes: 20 })).toBe(false);
  });
});
