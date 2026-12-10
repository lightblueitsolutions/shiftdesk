import { describe, expect, it } from "vitest";

import { EVENT_DEFS } from "@/lib/notifications/events";
import { CHANNELS, renderSample, templatesFor, unknownPlaceholders } from "@/lib/templates/catalogue";

describe("message template catalogue", () => {
  it("has every notification event on every channel, plus the open-shift WhatsApp message", () => {
    for (const c of CHANNELS) {
      const keys = templatesFor(c.value).map((t) => t.key);
      for (const e of EVENT_DEFS) expect(keys).toContain(e.key);
    }
    expect(templatesFor("whatsapp").map((t) => t.key)).toContain("whatsapp_open_shift");
  });

  it("only uses placeholders each template offers, and fits its channel's limit", () => {
    for (const c of CHANNELS) {
      for (const t of templatesFor(c.value)) {
        expect(unknownPlaceholders(`${t.subject ?? ""} ${t.body}`, t.placeholders), `${c.value}/${t.key}`).toEqual([]);
        expect(t.body.length).toBeLessThanOrEqual(c.maxBody);
      }
    }
  });

  it("fills every default with sample values in the preview", () => {
    for (const c of CHANNELS) for (const t of templatesFor(c.value)) expect(renderSample(t.body), `${c.value}/${t.key}`).not.toMatch(/\{\{/);
  });

  it("flags a placeholder the template can't fill", () => {
    expect(unknownPlaceholders("Hi {{doctor_name}} {{salary}}", ["doctor_name"])).toEqual(["salary"]);
  });
});
