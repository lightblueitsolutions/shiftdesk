/**
 * The round-off engine (spec section 8). Pure, so it can be tested and reused
 * by the wage run without a database.
 *
 * Everything is anchored to the scheduled start and end, never the clock.
 * Each of the three parts of a rule set is "free up to `grace` minutes, then
 * rounded up in `step`-minute steps". The tenant sets them (Settings >
 * Attendance Rules, per branch, per permanent doctor); the defaults are the
 * spec's bands:
 *
 *   late check-in   0–20 → 0   21–50 → 30   51–80 → 60 …   (cut)
 *   early check-out 0–20 → 0   21–50 → 30   51–80 → 60 …   (cut)
 *   late check-out  0–19 → 0   20–49 → 30   50–79 → 60 …   (paid OT)
 */

const MIN = 60_000;

export type RoundingRules = {
  lateGrace: number;
  lateStep: number;
  earlyOutGrace: number;
  earlyOutStep: number;
  otGrace: number;
  otStep: number;
};

export const DEFAULT_ROUNDING: RoundingRules = {
  lateGrace: 20,
  lateStep: 30,
  earlyOutGrace: 20,
  earlyOutStep: 30,
  otGrace: 19,
  otStep: 30,
};

/** Minutes past a free allowance, rounded up to the next whole step. */
export function roundOff(minutes: number, grace: number, step: number): number {
  if (minutes <= grace) return 0;
  return Math.ceil((minutes - grace) / Math.max(1, step)) * Math.max(1, step);
}

export function lateRoundOff(lateMinutes: number, rules: RoundingRules = DEFAULT_ROUNDING): number {
  return roundOff(lateMinutes, rules.lateGrace, rules.lateStep);
}

export function overtimeRoundOff(overMinutes: number, rules: RoundingRules = DEFAULT_ROUNDING): number {
  return roundOff(overMinutes, rules.otGrace, rules.otStep);
}

export function earlyOutRoundOff(earlyMinutes: number, rules: RoundingRules = DEFAULT_ROUNDING): number {
  return roundOff(earlyMinutes, rules.earlyOutGrace, rules.earlyOutStep);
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
  rules?: RoundingRules;
}): Computed {
  const rules = input.rules ?? DEFAULT_ROUNDING;
  const { scheduledIn, scheduledOut, actualIn, actualOut } = input;
  if (!actualIn) {
    return { effectiveIn: null, effectiveOut: null, lateMinutes: null, lateTreatment: "not_late", regularMinutes: null, otMinutes: null };
  }

  // Arriving early earns nothing: effective time starts at the scheduled start.
  const lateMinutes = Math.max(0, Math.floor((actualIn.getTime() - scheduledIn.getTime()) / MIN));
  let lateTreatment: LateTreatment = "not_late";
  let effectiveIn = scheduledIn;
  if (lateMinutes > 0 && lateMinutes <= rules.lateGrace) lateTreatment = "within_grace";
  else if (lateMinutes > rules.lateGrace) {
    if (input.waiverAvailable) lateTreatment = "waived";
    else {
      lateTreatment = "deducted";
      effectiveIn = new Date(scheduledIn.getTime() + lateRoundOff(lateMinutes, rules) * MIN);
    }
  }

  if (!actualOut) {
    return { effectiveIn, effectiveOut: null, lateMinutes, lateTreatment, regularMinutes: null, otMinutes: null };
  }

  // Leaving late is overtime; leaving early is cut like a late arrival in
  // reverse (Ibrahim, 26 Nov: "like this for early checkout as well").
  const diff = Math.floor((actualOut.getTime() - scheduledOut.getTime()) / MIN);
  let effectiveOut =
    diff >= 0
      ? new Date(scheduledOut.getTime() + overtimeRoundOff(diff, rules) * MIN)
      : new Date(scheduledOut.getTime() - earlyOutRoundOff(-diff, rules) * MIN);
  if (effectiveOut < effectiveIn) effectiveOut = effectiveIn;

  const regularEnd = Math.min(effectiveOut.getTime(), scheduledOut.getTime());
  const regularMinutes = Math.max(0, Math.round((regularEnd - effectiveIn.getTime()) / MIN));
  const otMinutes = Math.max(0, Math.round((effectiveOut.getTime() - scheduledOut.getTime()) / MIN));

  return { effectiveIn, effectiveOut, lateMinutes, lateTreatment, regularMinutes, otMinutes };
}
