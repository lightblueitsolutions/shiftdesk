import { describe, expect, it, vi } from "vitest";

import { runFinalApproval } from "./final-approval";

function steps(over: Partial<Record<"decide" | "writeAttendance", string | null>> = {}) {
  return {
    decide: vi.fn(async () => over.decide ?? null),
    writeAttendance: vi.fn(async () => over.writeAttendance ?? null),
    linkAttendance: vi.fn(async () => {}),
    revertDecision: vi.fn(async () => {}),
  };
}

describe("runFinalApproval (BUG-19)", () => {
  it("decides, then writes attendance, then links it", async () => {
    const s = steps();
    expect(await runFinalApproval(s)).toBeNull();
    expect(s.writeAttendance).toHaveBeenCalledOnce();
    expect(s.linkAttendance).toHaveBeenCalledOnce();
    expect(s.revertDecision).not.toHaveBeenCalled();
  });

  it("leaves attendance untouched when the decision is refused (withdrawn meanwhile)", async () => {
    const s = steps({ decide: "This request has already been decided." });
    expect(await runFinalApproval(s)).toBe("This request has already been decided.");
    expect(s.writeAttendance).not.toHaveBeenCalled();
    expect(s.revertDecision).not.toHaveBeenCalled();
  });

  it("puts the decision back to pending when the attendance write fails", async () => {
    const s = steps({ writeAttendance: "Attendance for Dec 2026 at this branch is locked." });
    const error = await runFinalApproval(s);
    expect(error).toContain("locked");
    expect(error).toContain("still pending");
    expect(s.revertDecision).toHaveBeenCalledOnce();
    expect(s.linkAttendance).not.toHaveBeenCalled();
  });
});
