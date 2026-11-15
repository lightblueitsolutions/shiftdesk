/**
 * Calendar dates as `YYYY-MM-DD` strings in the organisation's own zone.
 *
 * The server runs in UTC, so `new Date().toISOString()` gives yesterday's date
 * for an Indian clinic until 05:30. Anything that asks "what is today" must go
 * through `todayIn` with the entity's timezone.
 */
export function todayIn(timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}

/** Shifts a `YYYY-MM-DD` date by whole days, independent of any zone. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
