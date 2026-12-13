import { describe, expect, it } from "vitest";

import { activityText, AI_REFUSALS, dayStart, formatWhen, refusalText, statusLine, viaAiLabel } from "./view";

describe("AI connector wording (LBIT v6.1 §22)", () => {
  it("says every refusal in plain words, and falls back to inactive", () => {
    expect(Object.keys(AI_REFUSALS).sort()).toEqual(["inactive", "plan", "rate_limited", "role_off", "unknown_app", "user_off"]);
    expect(refusalText("role_off")).toMatch(/^Your role doesn't include AI assistant access\. .*AI assistant \(MCP\).*Role Master/);
    expect(refusalText("user_off")).toMatch(/AI Assistant switch is Off/);
    expect(refusalText("something_new")).toBe(AI_REFUSALS.inactive);
    expect(refusalText(null)).toBeNull();
  });

  it("names connected apps once each", () => {
    expect(statusLine([])).toBe("No AI connected");
    expect(statusLine([{ ai_app: "Claude" }, { ai_app: "ChatGPT" }, { ai_app: "Claude" }])).toBe("Connected: Claude, ChatGPT");
  });

  it("writes each AI Activity row as an action", () => {
    expect(activityText({ kind: "connected", reason: null, action: null, tool: null })).toBe("Connected");
    expect(activityText({ kind: "disconnected", reason: "role_off", action: null, tool: null })).toBe(
      "Disconnected: AI assistant (MCP) turned off for the role",
    );
    // Rows recorded while the organisation-wide switch existed still read in plain words.
    expect(activityText({ kind: "disconnected", reason: "tenant_off", action: null, tool: null })).toBe(
      "Disconnected: AI assistant access switched off for the organisation",
    );
    expect(activityText({ kind: "refused", reason: "tenant_off", action: null, tool: null })).toBe(
      "Refused: AI assistant access was switched off for the organisation",
    );
    expect(activityText({ kind: "disconnected", reason: "two_factor_reset", action: null, tool: null })).toBe(
      "Disconnected: two-factor sign-in was reset",
    );
    expect(activityText({ kind: "refused", reason: "user_off", action: null, tool: null })).toBe(`Refused: ${AI_REFUSALS.user_off}`);
    expect(activityText({ kind: "tool_called", reason: null, action: "Viewed roster 2026-12-14 to 2026-12-20", tool: "roster" })).toBe(
      "Viewed roster 2026-12-14 to 2026-12-20",
    );
  });

  it("marks audit rows made through an AI app", () => {
    expect(viaAiLabel("Claude")).toBe("via AI assistant (Claude)");
    expect(viaAiLabel(null)).toBeNull();
  });

  it("shows Not yet for a time that has not happened", () => {
    expect(formatWhen(null, "Asia/Kolkata")).toBe("Not yet");
    expect(formatWhen("2026-12-13T04:30:00Z", "Asia/Kolkata")).toMatch(/13 Dec 2026/);
  });

  it("starts filter days on the organisation's clock", () => {
    expect(dayStart("2026-12-13", "Asia/Kolkata")).toBe("2026-12-12T18:30:00.000Z");
    expect(dayStart("2026-12-13", "Asia/Kolkata", 1)).toBe("2026-12-13T18:30:00.000Z");
    expect(dayStart("2026-12-13", "UTC")).toBe("2026-12-13T00:00:00.000Z");
    expect(dayStart("13/12/2026", "UTC")).toBeNull();
    expect(dayStart(undefined, "UTC")).toBeNull();
  });
});
