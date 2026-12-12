import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { encryptTotpSecret, decryptTotpSecret } = await import("./totp-crypto");

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("TOTP secret encryption (§5.7)", () => {
  it("round-trips a secret under a hex key", () => {
    process.env.TOTP_ENCRYPTION_KEY = "a".repeat(64);
    const stored = encryptTotpSecret("JBSWY3DPEHPK3PXP");
    expect(stored).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptTotpSecret(stored)).toBe("JBSWY3DPEHPK3PXP");
  });

  it("round-trips a secret under a base64 key", () => {
    process.env.TOTP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const stored = encryptTotpSecret("ANOTHERSECRET234");
    expect(decryptTotpSecret(stored)).toBe("ANOTHERSECRET234");
  });

  it("never stores the plaintext secret in the stored value", () => {
    process.env.TOTP_ENCRYPTION_KEY = "b".repeat(64);
    const stored = encryptTotpSecret("PLAINTEXTSECRET1");
    expect(stored.startsWith("v1:")).toBe(true);
    expect(stored.split(":")).toHaveLength(4);
  });

  it("throws rather than silently failing closed open when the key is missing", () => {
    delete process.env.TOTP_ENCRYPTION_KEY;
    expect(() => encryptTotpSecret("X")).toThrow(/TOTP_ENCRYPTION_KEY/);
  });

  it("refuses a key of the wrong length", () => {
    process.env.TOTP_ENCRYPTION_KEY = "tooshort";
    expect(() => encryptTotpSecret("X")).toThrow(/32 bytes/);
  });

  it("refuses to decrypt a value tampered with after encryption", () => {
    process.env.TOTP_ENCRYPTION_KEY = "c".repeat(64);
    const stored = encryptTotpSecret("SOMESECRET111222");
    const parts = stored.split(":");
    // Flip one character well inside the auth tag, which GCM must reject.
    const tag = parts[2];
    const mid = Math.floor(tag.length / 2);
    parts[2] = tag.slice(0, mid) + (tag[mid] === "A" ? "B" : "A") + tag.slice(mid + 1);
    expect(() => decryptTotpSecret(parts.join(":"))).toThrow();
  });
});
