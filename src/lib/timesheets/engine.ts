/**
 * The round-off engine (spec section 8). Pure, so it can be tested and reused
 * by the wage run without a database.
 *
 * Everything is anchored to the scheduled start and end, never the clock.
 * The bands repeat every hour, which is how the spec's "60+ continues in
 * further 30-minute steps" reads:
 *
 *   late check-in   0–20 → +0   21–50 → +30   51–59 → +60
 *   late check-out  0–19 → +0   20–49 → +30   50–59 → +60   (paid OT)
 *
 * The two sets are deliberately asymmetric; the spec confirms it is not a typo.
 */

const MIN = 60_000;

export function lateRoundOff(lateMinutes: number): number {
  if (lateMinutes <= 0) return 0;
  const r = lateMinutes % 60;
  return Math.floor(lateMinutes / 60) * 60 + (r <= 20 ? 0 : r <= 50 ? 30 : 60);
}

export function overtimeRoundOff(overMinutes: number): number {
  if (overMinutes <= 0) return 0;
  const r = overMinutes % 60;
  return Math.floor(overMinutes / 60) * 60 + (r <= 19 ? 0 : r <= 49 ? 30 : 60);
}

export type LateTreatment = "not_late" | "within_grace" | "waived" | "deducted";

export type Computed = {
  effectiveIn: Date | null;
  effectiveOut: Date | null;
  lateMinutes: number | null;
  lateTreatment: LateTreatment;
  regularMinutes: number | null;
  otMinutes: number | null;
};

export function computeAttendance(input: {
  scheduledIn: Date;
  scheduledOut: Date;
  actualIn: Date | null;
  actualOut: Date | null;
  /** Whether a waiver is available (or already spent on this very record). */
  waiverAvailable: boolean;
}): Computed {
  const { scheduledIn, scheduledOut, actualIn, actualOut } = input;
  if (!actualIn) {
    return { effectiveIn: null, effectiveOut: null, lateMinutes: null, lateTreatment: "not_late", regularMinutes: null, otMinutes: null };
  }

  // Arriving early earns nothing: effective time starts at the scheduled start.
  const lateMinutes = Math.max(0, Math.floor((actualIn.getTime() - scheduledIn.getTime()) / MIN));
  let lateTreatment: LateTreatment = "not_late";
  let effectiveIn = scheduledIn;
  if (lateMinutes > 0 && lateMinutes <= 20) lateTreatment = "within_grace";
  else if (lateMinutes > 20) {
    if (input.waiverAvailable) lateTreatment = "waived";
    else {
      lateTreatment = "deducted";
      effectiveIn = new Date(scheduledIn.getTime() + lateRoundOff(lateMinutes) * MIN);
    }
  }

  if (!actualOut) {
    return { effectiveIn, effectiveOut: null, lateMinutes, lateTreatment, regularMinutes: null, otMinutes: null };
  }

  // Leaving late is overtime, in the check-out bands. Leaving early is not
  // covered by the spec; it is treated like a late arrival in reverse (the
  // check-in bands, deducted from the scheduled end).
  const diff = Math.floor((actualOut.getTime() - scheduledOut.getTime()) / MIN);
  let effectiveOut =
    diff >= 0
      ? new Date(scheduledOut.getTime() + overtimeRoundOff(diff) * MIN)
      : new Date(scheduledOut.getTime() - lateRoundOff(-diff) * MIN);
  if (effectiveOut < effectiveIn) effectiveOut = effectiveIn;

  const regularEnd = Math.min(effectiveOut.getTime(), scheduledOut.getTime());
  const regularMinutes = Math.max(0, Math.round((regularEnd - effectiveIn.getTime()) / MIN));
  const otMinutes = Math.max(0, Math.round((effectiveOut.getTime() - scheduledOut.getTime()) / MIN));

  return { effectiveIn, effectiveOut, lateMinutes, lateTreatment, regularMinutes, otMinutes };
}
