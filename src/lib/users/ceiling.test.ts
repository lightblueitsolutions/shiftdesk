import { describe, expect, it } from "vitest";

import { roleWithinActor } from "./ceiling";

const manager = { isEntityAdmin: false, permissions: new Set(["users.manage", "schedule.manage"]) };

describe("roleWithinActor (BUG-04)", () => {
  it("allows a role whose permissions the actor all holds", () => {
    expect(roleWithinActor(manager, ["schedule.manage"])).toBe(true);
  });
  it("allows a role with no permissions", () => {
    expect(roleWithinActor(manager, [])).toBe(true);
  });
  it("refuses a role with one permission the actor lacks", () => {
    expect(roleWithinActor(manager, ["schedule.manage", "wage.manage"])).toBe(false);
  });
  it("lets an entity admin grant anything", () => {
    expect(roleWithinActor({ isEntityAdmin: true, permissions: new Set() }, ["wage.manage"])).toBe(true);
  });
});
