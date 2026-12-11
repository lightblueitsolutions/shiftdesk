import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { findMigrationProblems } from "../../scripts/check-migrations.mjs";

describe("supabase/migrations (BUG-07)", () => {
  it("has a unique 14-digit version on every file", () => {
    const files = readdirSync(new URL("../../supabase/migrations/", import.meta.url));
    expect(findMigrationProblems(files)).toEqual([]);
  });

  it("flags a repeated version", () => {
    expect(findMigrationProblems(["20260101000000_a.sql", "20260101000000_b.sql"])).toEqual([
      "20260101000000_b.sql: version 20260101000000 already used by 20260101000000_a.sql",
    ]);
  });

  it("flags a malformed name", () => {
    expect(findMigrationProblems(["2026_bad.sql"])).toHaveLength(1);
  });
});
