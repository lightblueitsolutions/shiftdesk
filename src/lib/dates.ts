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

/** 0 = Sunday … 6 = Saturday, matching Postgres `extract(dow …)`. */
export function dayOfWeek(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/**
 * The Sunday on or before `date`. Rosters and weekly overtime both run
 * Sunday to Saturday (Ibrahim, 26 Nov 2026; Demo audit B-18).
 */
export function weekStartOf(date: string): string {
  return addDays(date, -dayOfWeek(date));
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

/** "10/12/2026" */
export function formatDay(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

/** "Thu, 10/12/2026" — schedule headers only, where the weekday aids scanning. */
export function formatDayWithWeekday(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "short",
    timeZone: "UTC",
  });
  return `${weekday}, ${formatDay(date)}`;
}

/** An instant as "10/12/2026" in the given zone. */
export function formatInstantDate(instant: string | Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(
    new Date(instant),
  );
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")}`;
}

/** An instant as "10/12/2026, 2:30 pm" in the given zone. */
export function formatInstantDateTime(instant: string | Date, timeZone: string): string {
  const time = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(instant));
  return `${formatInstantDate(instant, timeZone)}, ${time}`;
}

/** "09:00:00" → "9:00 am" */
export function formatTime(time: string | null): string {
  if (!time) return "";
  const [h, m] = time.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Length of a shift in minutes; an end at or before the start runs past midnight. */
export function shiftMinutes(start: string, end: string): number {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const d = toMin(end) - toMin(start);
  return d > 0 ? d : d + 24 * 60;
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** Minutes the zone is ahead of UTC at `instant`, e.g. 330 for India. */
function offsetMinutes(instant: number, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
    .formatToParts(new Date(instant))
    .find((p) => p.type === "timeZoneName")?.value;
  const m = name?.match(/GMT([+-])(\d{2}):?(\d{2})?/);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
}

/** A wall-clock time in the organisation's zone ("2026-11-23", "09:00") as an instant. */
export function zonedInstant(date: string, time: string, timeZone: string): Date {
  const naive = Date.parse(`${date}T${time.slice(0, 5)}:00Z`);
  let utc = naive - offsetMinutes(naive, timeZone) * 60_000;
  // Second pass settles a guess that landed across a DST change.
  utc = naive - offsetMinutes(utc, timeZone) * 60_000;
  return new Date(utc);
}

/**
 * Whether a shift's scheduled end has passed. An end at or before the start
 * means the shift runs past midnight. A shift that ended with no check-in is
 * a missed shift: check-in closes and regularisation takes over (Demo audit
 * B-06).
 */
export function shiftHasEnded(date: string, start: string, end: string, timeZone: string): boolean {
  const s = zonedInstant(date, start, timeZone);
  let e = zonedInstant(date, end, timeZone);
  if (e <= s) e = zonedInstant(addDays(date, 1), end, timeZone);
  return e.getTime() <= Date.now();
}

/** An instant as "HH:MM" on the organisation's clock. */
export function wallTime(instant: string | Date | null, timeZone: string): string {
  if (!instant) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(instant),
  );
}
