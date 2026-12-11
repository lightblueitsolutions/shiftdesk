#!/usr/bin/env node
// Prints a PROVISION_PASSPHRASE_SCRYPT value ("<salt hex>:<key hex>") for the
// tenant-onboarding passphrase (BUG-23). The passphrase is read from stdin so
// it never lands in shell history:
//   node scripts/hash-passphrase.mjs
// Paste the output into Vercel as PROVISION_PASSPHRASE_SCRYPT (Production,
// Sensitive), then remove PROVISION_PASSPHRASE_SHA256.
import { randomBytes, scryptSync } from "node:crypto";
import { createInterface } from "node:readline";

const rl = createInterface({ input: process.stdin, output: process.stderr });
rl.question("Passphrase: ", (phrase) => {
  rl.close();
  if (!phrase || phrase.length < 12) {
    console.error("Use at least 12 characters.");
    process.exit(1);
  }
  const salt = randomBytes(16);
  const key = scryptSync(phrase, salt, 32);
  console.log(`${salt.toString("hex")}:${key.toString("hex")}`);
});
