import { describe, expect, it } from "vitest";

import { canaryLabel } from "@/lib/autofix-canary";

describe("canaryLabel", () => {
  it("uses the part after the colon", () => {
    expect(canaryLabel("a: b ")).toBe("B");
  });

  it("does not throw when there is no colon", () => {
    expect(canaryLabel("canary")).toBe("CANARY");
  });
});
