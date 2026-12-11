import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sendSms, smsProviderConfigured, whatsAppApiProviderConfigured } from "./providers";

describe("SMS and WhatsApp API providers (BUG-22)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("stay unavailable even when env names a provider with a key", () => {
    vi.stubEnv("SMS_PROVIDER", "msg91");
    vi.stubEnv("SMS_API_KEY", "x");
    vi.stubEnv("WHATSAPP_API_PROVIDER", "gupshup");
    vi.stubEnv("WHATSAPP_API_KEY", "x");
    expect(smsProviderConfigured()).toBe(false);
    expect(whatsAppApiProviderConfigured()).toBe(false);
  });

  it("send nothing and say so", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await sendSms({ to: "+919876543210", body: "hi", providerTemplateId: null });
    expect(result).toEqual({ ok: false, error: "not_configured" });
  });
});
