/**
 * The final approval of a regularisation, in the order that keeps the
 * request and the attendance consistent (BUG-19).
 *
 * The decision is recorded first; the database refuses it if the request
 * was withdrawn or decided meanwhile, and then attendance is never touched.
 * Only after it succeeds is the attendance rewritten. If that write fails,
 * the decision is put back to pending, so a request never says "approved"
 * over attendance that wasn't changed.
 */
export async function runFinalApproval(steps: {
  decide: () => Promise<string | null>;
  writeAttendance: () => Promise<string | null>;
  linkAttendance: () => Promise<void>;
  revertDecision: () => Promise<void>;
}): Promise<string | null> {
  const decided = await steps.decide();
  if (decided) return decided;

  const written = await steps.writeAttendance();
  if (written) {
    await steps.revertDecision();
    return `${written} The approval was undone; the request is still pending.`;
  }

  await steps.linkAttendance();
  return null;
}
