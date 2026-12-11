import { randomBytes, scryptSync } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const { passphraseMatches, provisionAdminEmail, provisioningConfigured, sha256 } = await import("./gate");

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

function setScrypt(phrase: string) {
  const salt = randomBytes(16);
  process.env.PROVISION_PASSPHRASE_SCRYPT = `${salt.toString("hex")}:${scryptSync(phrase, salt, 32).toString("hex")}`;
}

describe("provisioning gate settings (BUG-23)", () => {
  it("has no built-in admin email or passphrase", () => {
    delete process.env.PROVISION_ADMIN_EMAIL;
    delete process.env.PROVISION_PASSPHRASE_SCRYPT;
    delete process.env.PROVISION_PASSPHRASE_SHA256;
    expect(provisionAdminEmail()).toBeNull();
    expect(provisioningConfigured()).toBe(false);
    expect(passphraseMatches("anything")).toBe(false);
  });

  it("checks a scrypt passphrase", () => {
    process.env.PROVISION_ADMIN_EMAIL = "Admin@Example.com ";
    setScrypt("correct horse battery staple");
    expect(provisionAdminEmail()).toBe("admin@example.com");
    expect(provisioningConfigured()).toBe(true);
    expect(passphraseMatches("correct horse battery staple")).toBe(true);
    expect(passphraseMatches("correct horse battery stapler")).toBe(false);
  });

  it("still accepts the legacy SHA-256 setting when no scrypt one is set", () => {
    delete process.env.PROVISION_PASSPHRASE_SCRYPT;
    process.env.PROVISION_PASSPHRASE_SHA256 = sha256("legacy phrase");
    expect(passphraseMatches("legacy phrase")).toBe(true);
    expect(passphraseMatches("other")).toBe(false);
  });

  it("prefers scrypt over SHA-256 when both are set", () => {
    process.env.PROVISION_PASSPHRASE_SHA256 = sha256("old phrase");
    setScrypt("new phrase");
    expect(passphraseMatches("new phrase")).toBe(true);
    expect(passphraseMatches("old phrase")).toBe(false);
  });

  it("refuses a malformed scrypt setting rather than falling back", () => {
    process.env.PROVISION_PASSPHRASE_SHA256 = sha256("old phrase");
    process.env.PROVISION_PASSPHRASE_SCRYPT = "not-a-hash";
    expect(passphraseMatches("old phrase")).toBe(false);
  });
});
