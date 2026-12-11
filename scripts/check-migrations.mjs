#!/usr/bin/env node
// BUG-07: Supabase records an applied migration by its 14-digit version.
// Two files sharing one version can make a fresh environment fail on a
// duplicate key, or silently skip the second file. Fails if any version
// repeats, or if a file name isn't `<14 digits>_<name>.sql`.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export function findMigrationProblems(files) {
  const problems = [];
  const seen = new Map();
  for (const f of files.filter((f) => f.endsWith(".sql")).sort()) {
    const m = /^(\d{14})_[a-z0-9_]+\.sql$/.exec(f);
    if (!m) {
      problems.push(`${f}: name must be <14-digit version>_<snake_case>.sql`);
      continue;
    }
    if (seen.has(m[1])) problems.push(`${f}: version ${m[1]} already used by ${seen.get(m[1])}`);
    else seen.set(m[1], f);
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const problems = findMigrationProblems(readdirSync(dir));
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("migrations: every version is unique");
}
