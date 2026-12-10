import { describe, expect, it } from "vitest";

import { formatDay, formatDayWithWeekday, formatInstantDate, formatInstantDateTime } from "@/lib/dates";

describe("formatDay", () => {
  it("renders a date-only string as dd/mm/yyyy", () => {
    expect(formatDay("2026-12-10")).toBe("10/12/2026");
  });
});

describe("formatDayWithWeekday", () => {
  it("prefixes the short weekday onto dd/mm/yyyy", () => {
    expect(formatDayWithWeekday("2026-12-10")).toBe("Thu, 10/12/2026");
  });
});

describe("formatInstantDate", () => {
  it("renders an instant as dd/mm/yyyy in the given zone", () => {
    expect(formatInstantDate("2026-12-10T20:00:00Z", "Asia/Kolkata")).toBe("11/12/2026");
  });
});

describe("formatInstantDateTime", () => {
  it("appends the time after the dd/mm/yyyy date", () => {
    expect(formatInstantDateTime("2026-12-10T08:30:00Z", "Asia/Kolkata")).toBe("10/12/2026, 2:00 pm");
  });
});
