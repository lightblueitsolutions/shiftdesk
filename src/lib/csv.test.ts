import { describe, expect, it } from "vitest";

import { csvText } from "./csv";

describe("csvText (BUG-26)", () => {
  it("quotes plain text and doubles quotes", () => {
    expect(csvText('Dr "Asha" Nair')).toBe('"Dr ""Asha"" Nair"');
  });
  it.each(["=1+1", "+91", "-2", "@SUM(A1)", "\t=1+1", "\r=1+1"])("neutralises a formula-like start: %j", (v) => {
    expect(csvText(v)).toBe(`"'${v}"`);
  });
  it("leaves a tab or = later in the text alone", () => {
    expect(csvText("a\t=b")).toBe('"a\t=b"');
  });
});
