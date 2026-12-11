import { describe, expect, it } from "vitest";

import { isReadOnly, subscriptionNotice } from "./subscription";

describe("subscription status (BUG-20)", () => {
  it("is read-only only when suspended or cancelled", () => {
    expect(isReadOnly("active")).toBe(false);
    expect(isReadOnly("grace")).toBe(false);
    expect(isReadOnly("suspended")).toBe(true);
    expect(isReadOnly("cancelled")).toBe(true);
  });

  it("shows no banner for an active subscription", () => {
    expect(subscriptionNotice("active", null)).toBeNull();
  });

  it("names the last day of the grace period", () => {
    const notice = subscriptionNotice("grace", "2026-12-31");
    expect(notice?.tone).toBe("warning");
    expect(notice?.text).toContain("31/12/2026");
  });

  it("says clock-in still works while suspended", () => {
    const notice = subscriptionNotice("suspended", null);
    expect(notice?.tone).toBe("danger");
    expect(notice?.text).toContain("clock in or out");
  });
});
