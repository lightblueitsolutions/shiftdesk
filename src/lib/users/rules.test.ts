import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { synthesiseLoginEmail } = await import("./rules");

describe("synthesiseLoginEmail (BUG-09)", () => {
  it("keeps the reserved .invalid domain under the org", () => {
    expect(synthesiseLoginEmail("Asha", 1042)).toMatch(/^asha\.[0-9a-f]{12}@1042\.users\.shiftdesk\.invalid$/);
  });
  it("can't be guessed from the username and org id", () => {
    expect(synthesiseLoginEmail("asha", 1042)).not.toBe(synthesiseLoginEmail("asha", 1042));
  });
  it("fits an email local part for the longest username", () => {
    const local = synthesiseLoginEmail("a".repeat(32), 1).split("@")[0];
    expect(local.length).toBeLessThanOrEqual(64);
  });
});
