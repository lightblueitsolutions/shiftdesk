import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requiresSecondFactor: vi.fn() }));
vi.mock("@/lib/auth/totp-crypto", () => ({ decryptTotpSecret: vi.fn() }));
vi.mock("@/lib/auth/totp", () => ({ verifyTotpCode: vi.fn() }));
vi.mock("@/lib/auth/two-factor", () => ({ markSecondFactorCleared: vi.fn(), secondFactorAlreadyCleared: vi.fn() }));
vi.mock("@/lib/email/resend", () => ({ sendEmail: vi.fn() }));
vi.mock("@/lib/email/template", () => ({ emailShell: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const { allowedSecondFactorMethods } = await import("./two-factor-policy");

function user(methods: string[]) {
  return { twoFactor: { methods } } as unknown as Parameters<typeof allowedSecondFactorMethods>[0];
}

describe("second-factor method selection (§5.7) — the never-email-then-email rule", () => {
  it("offers both when the role allows both and the first factor was a password", () => {
    expect(allowedSecondFactorMethods(user(["email", "authenticator"]), "password")).toEqual(["email", "authenticator"]);
  });

  it("drops email entirely when the first factor was already an email code", () => {
    expect(allowedSecondFactorMethods(user(["email", "authenticator"]), "otp")).toEqual(["authenticator"]);
  });

  it("never offers a method the role does not allow, whatever the first factor was", () => {
    expect(allowedSecondFactorMethods(user(["authenticator"]), "password")).toEqual(["authenticator"]);
    expect(allowedSecondFactorMethods(user(["email"]), "otp")).toEqual([]);
  });
});
