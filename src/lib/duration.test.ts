import { describe, expect, it } from "vitest";

import { formatDurationWorked, formatElapsed } from "@/lib/duration";

describe("formatElapsed", () => {
  it("drops the hour segment under an hour", () => {
    expect(formatElapsed(65)).toBe("01:05");
  });

  it("shows hours once past an hour", () => {
    expect(formatElapsed(3600 + 2 * 60 + 3)).toBe("1:02:03");
  });

  it("clamps negative input to zero", () => {
    expect(formatElapsed(-5)).toBe("00:00");
  });
});

describe("formatDurationWorked", () => {
  it("formats a mixed span", () => {
    expect(
      formatDurationWorked("2026-12-01T08:00:00Z", "2026-12-01T14:02:00Z"),
    ).toBe("6h 2m");
  });

  it("never goes negative when checkout precedes checkin", () => {
    expect(
      formatDurationWorked("2026-12-01T14:00:00Z", "2026-12-01T08:00:00Z"),
    ).toBe("0m");
  });
});
