import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { buildAuthEmails, verifyHookSignature } = await import("./send-email-hook");

// A made-up test secret, base64 of "test-secret-for-unit-tests-only".
const RAW = Buffer.from("test-secret-for-unit-tests-only").toString("base64");
const SECRET = `v1,whsec_${RAW}`;

function sign(id: string, ts: string, body: string, raw = RAW) {
  const sig = createHmac("sha256", Buffer.from(raw, "base64")).update(`${id}.${ts}.${body}`).digest("base64");
  return `v1,${sig}`;
}

describe("Send Email hook signature (decision #10)", () => {
  const body = JSON.stringify({ user: { email: "a@example.com" } });
  const now = 1_800_000_000;

  it("accepts a correct signature inside the window", () => {
    const ts = String(now);
    expect(verifyHookSignature(SECRET, { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body) }, body, now)).toBe(true);
  });

  it("accepts one good signature among several (key rotation)", () => {
    const ts = String(now);
    const header = `v1,AAAA ${sign("msg_1", ts, body)}`;
    expect(verifyHookSignature(SECRET, { id: "msg_1", timestamp: ts, signature: header }, body, now)).toBe(true);
  });

  it("refuses a changed body, a wrong secret, an old timestamp and missing parts", () => {
    const ts = String(now);
    const good = sign("msg_1", ts, body);
    expect(verifyHookSignature(SECRET, { id: "msg_1", timestamp: ts, signature: good }, body + " ", now)).toBe(false);
    const other = Buffer.from("another-secret").toString("base64");
    expect(verifyHookSignature(SECRET, { id: "msg_1", timestamp: ts, signature: sign("msg_1", ts, body, other) }, body, now)).toBe(false);
    expect(verifyHookSignature(SECRET, { id: "msg_1", timestamp: ts, signature: good }, body, now + 301)).toBe(false);
    expect(verifyHookSignature("", { id: "msg_1", timestamp: ts, signature: good }, body, now)).toBe(false);
    expect(verifyHookSignature(SECRET, { id: null, timestamp: ts, signature: good }, body, now)).toBe(false);
    expect(verifyHookSignature(SECRET, { id: "msg_1", timestamp: "abc", signature: good }, body, now)).toBe(false);
  });
});

describe("Send Email hook emails (decision #10)", () => {
  it("sends a code-only sign-in email, with the code kept out of the subject", () => {
    const r = buildAuthEmails({ user: { email: "a@example.com" }, email_data: { token: "123456", email_action_type: "magiclink" } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.emails).toHaveLength(1);
    expect(r.emails[0].to).toBe("a@example.com");
    expect(r.emails[0].html).toContain("123456");
    expect(r.emails[0].html).not.toMatch(/href=/);
    expect(r.emails[0].subject).not.toContain("123456");
  });

  it("handles recovery, reauthentication, invite and signup", () => {
    for (const type of ["recovery", "reauthentication", "invite", "signup", "email"]) {
      const r = buildAuthEmails({ user: { email: "a@example.com" }, email_data: { token: "654321", email_action_type: type } });
      expect(r.ok, type).toBe(true);
    }
  });

  it("sends two codes for a secure email change, respecting Supabase's reversed fields", () => {
    const r = buildAuthEmails({
      user: { email: "old@example.com", new_email: "new@example.com" },
      email_data: { token: "111111", token_new: "222222", email_action_type: "email_change" },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.emails.map((e) => e.to)).toEqual(["old@example.com", "new@example.com"]);
    expect(r.emails[0].html).toContain("111111");
    expect(r.emails[1].html).toContain("222222");
  });

  it("sends one code to the new address when secure email change is off", () => {
    const r = buildAuthEmails({
      user: { email: "old@example.com", new_email: "new@example.com" },
      email_data: { token: "333333", email_action_type: "email_change" },
    });
    expect(r.ok && r.emails.map((e) => e.to)).toEqual(["new@example.com"]);
  });

  it("sends a notice with no code for security notifications", () => {
    const r = buildAuthEmails({ user: { email: "a@example.com" }, email_data: { email_action_type: "password_changed_notification" } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.emails[0].subject).toBe("ShiftDesk: your password was changed");
  });

  it("never mails a token that is not digits, and refuses unknown types", () => {
    expect(buildAuthEmails({ user: { email: "a@example.com" }, email_data: { token: "pkce_abc", email_action_type: "magiclink" } })).toEqual({
      ok: false,
      reason: "missing_fields",
    });
    expect(buildAuthEmails({ user: { email: "a@example.com" }, email_data: { token: "123456", email_action_type: "something_new" } })).toEqual({
      ok: false,
      reason: "unknown_type",
    });
    expect(buildAuthEmails({ email_data: { token: "123456", email_action_type: "magiclink" } })).toEqual({ ok: false, reason: "missing_fields" });
  });
});
