/**
 * Whether a save may raise the branch's late check-in alert (BUG-18).
 *
 * Only the save that creates the check-in counts. A check-out, a correction
 * or a recompute of the same shift carries the same late minutes but must
 * not alert again; that used to email the recipient twice.
 */
export function isNewLateCheckIn(params: {
  previousActualIn: string | null | undefined;
  newActualIn: Date | null;
  lateMinutes: number | null;
}): boolean {
  return !params.previousActualIn && params.newActualIn !== null && (params.lateMinutes ?? 0) > 0;
}
