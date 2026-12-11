import { addDays, zonedInstant } from "@/lib/dates";

/**
 * Typed "HH:MM" times belong to a calendar day the user never types. Picking
 * the day closest to the scheduled instant is what a person means: for a
 * 22:00–06:00 shift on D, "00:30" is D+1 00:30 (30 min late, not 21.5 hours
 * early), and for a 00:00 start "23:50" is the evening before (10 min early,
 * not 1430 min late). BUG-06.
 */
export function anchorNear(value: string, scheduled: Date, shiftDate: string, timeZone: string): Date {
  const candidates = [-1, 0, 1].map((d) => zonedInstant(addDays(shiftDate, d), value, timeZone));
  return candidates.reduce((best, c) =>
    Math.abs(c.getTime() - scheduled.getTime()) < Math.abs(best.getTime() - scheduled.getTime()) ? c : best,
  );
}

/** The shift's scheduled start and end; an end at or before the start runs past midnight. */
export function scheduledWindow(shiftDate: string, start: string, end: string, timeZone: string) {
  const scheduledIn = zonedInstant(shiftDate, start, timeZone);
  let scheduledOut = zonedInstant(shiftDate, end, timeZone);
  if (scheduledOut <= scheduledIn) scheduledOut = zonedInstant(addDays(shiftDate, 1), end, timeZone);
  return { scheduledIn, scheduledOut };
}

/**
 * A typed check-in/check-out pair for a shift. The check-in anchors near the
 * scheduled start, the check-out near the scheduled end; a check-out that
 * still lands at or before the check-in moves on a day.
 */
export function anchorTypedPair(
  inValue: string | null,
  outValue: string | null,
  shift: { shiftDate: string; start: string; end: string },
  timeZone: string,
): { actualIn: Date | null; actualOut: Date | null } {
  const { scheduledIn, scheduledOut } = scheduledWindow(shift.shiftDate, shift.start, shift.end, timeZone);
  const actualIn = inValue ? anchorNear(inValue, scheduledIn, shift.shiftDate, timeZone) : null;
  let actualOut = outValue ? anchorNear(outValue, scheduledOut, shift.shiftDate, timeZone) : null;
  if (actualIn && actualOut && actualOut <= actualIn) actualOut = new Date(actualOut.getTime() + 24 * 3600_000);
  return { actualIn, actualOut };
}
