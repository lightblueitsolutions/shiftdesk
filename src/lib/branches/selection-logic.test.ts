import { describe, expect, it } from "vitest";

import { resolveBranchSelectorView, resolveSelectedBranchId } from "./selection-logic";

describe("resolveSelectedBranchId", () => {
  it("never narrows when the caller has zero permitted branches", () => {
    expect(resolveSelectedBranchId(undefined, [])).toBeNull();
    expect(resolveSelectedBranchId("anything", [])).toBeNull();
  });

  it("never narrows when the caller has exactly one permitted branch, even with a cookie", () => {
    expect(resolveSelectedBranchId(undefined, ["b1"])).toBeNull();
    expect(resolveSelectedBranchId("b1", ["b1"])).toBeNull();
    // A forged cookie naming a branch outside the single-branch tenant is
    // also ignored, not just a cookie that happens to match it.
    expect(resolveSelectedBranchId("someone-elses-branch", ["b1"])).toBeNull();
  });

  it("honours a cookie that names one of several permitted branches", () => {
    expect(resolveSelectedBranchId("b2", ["b1", "b2", "b3"])).toBe("b2");
  });

  it("falls back to null (every permitted branch) when no cookie is set", () => {
    expect(resolveSelectedBranchId(undefined, ["b1", "b2"])).toBeNull();
  });

  it("rejects a cookie naming a branch the caller is not permitted to see — a forged or stale value, or another tenant's id — instead of trusting it", () => {
    expect(resolveSelectedBranchId("not-mine", ["b1", "b2"])).toBeNull();
    expect(resolveSelectedBranchId("other-tenants-branch", ["b1", "b2"])).toBeNull();
  });
});

describe("resolveBranchSelectorView", () => {
  const b1 = { id: "b1", shortName: "ASMCC - Mylapure" };
  const b2 = { id: "b2", shortName: "Aluva" };
  const b3 = { id: "b3", shortName: "Chathannoor" };

  it("renders a plain label, never a dropdown, for a single-branch login — Al Shifa today", () => {
    expect(resolveBranchSelectorView([b1], null, false)).toEqual({
      mode: "label",
      label: "ASMCC - Mylapure",
    });
  });

  it("never shows the misleading 'No branch'/dropdown chrome for zero visible branches", () => {
    expect(resolveBranchSelectorView([], null, false)).toEqual({ mode: "label", label: "No branch" });
  });

  it("restricted multi-branch user (e.g. a multi-branch doctor, or Ward/Campus HR staff): aggregate reads 'All my branches', never 'All Branches'", () => {
    const view = resolveBranchSelectorView([b1, b2], null, false);
    expect(view).toEqual({ mode: "dropdown", label: "All my branches", aggregateLabel: "All my branches" });
  });

  it("entity admin / branches.manage: aggregate reads 'All Branches', truthfully, since their branch list is the whole entity", () => {
    const view = resolveBranchSelectorView([b1, b2, b3], null, true);
    expect(view).toEqual({ mode: "dropdown", label: "All Branches", aggregateLabel: "All Branches" });
  });

  it("a selected branch's own name wins over the aggregate label regardless of role", () => {
    expect(resolveBranchSelectorView([b1, b2], "b2", false)).toMatchObject({ mode: "dropdown", label: "Aluva" });
    expect(resolveBranchSelectorView([b1, b2, b3], "b3", true)).toMatchObject({ mode: "dropdown", label: "Chathannoor" });
  });

  it("a selectedBranchId outside the permitted list is never trusted as a label — falls back to the aggregate", () => {
    const view = resolveBranchSelectorView([b1, b2], "not-permitted", false);
    expect(view).toMatchObject({ mode: "dropdown", label: "All my branches" });
  });
});
