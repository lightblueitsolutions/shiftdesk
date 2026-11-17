import { addDays } from "@/lib/dates";

export type ConsecutiveRun = { doctorId: string; start: string; end: string; length: number };

/**
 * Runs of consecutive calendar days present in `datesByDoctor`, per doctor.
 * Shared by the interactive 7th-Consecutive-Day report (session-scoped) and
 * the scheduled alert cron (admin-client, cross-tenant) so the two never
 * drift on what counts as a run.
 */
export function findConsecutiveRuns(datesByDoctor: Map<string, string[]>): ConsecutiveRun[] {
  const runs: ConsecutiveRun[] = [];
  for (const [doctorId, rawDates] of datesByDoctor) {
    const days = [...new Set(rawDates)].sort();
    let start = 0;
    for (let i = 1; i <= days.length; i++) {
      if (i < days.length && days[i] === addDays(days[i - 1], 1)) continue;
      runs.push({ doctorId, start: days[start], end: days[i - 1], length: i - start });
      start = i;
    }
  }
  return runs;
}

/** Total OT minutes per doctor across a set of attendance records. */
export function sumOtMinutesByDoctor<T extends { doctor_id: string; ot_minutes: number | null }>(
  records: T[],
): Map<string, number> {
  const sums = new Map<string, number>();
  for (const r of records) sums.set(r.doctor_id, (sums.get(r.doctor_id) ?? 0) + (r.ot_minutes ?? 0));
  return sums;
}

export const hoursFromMinutes = (minutes: number) => Math.round((minutes / 60) * 100) / 100;
