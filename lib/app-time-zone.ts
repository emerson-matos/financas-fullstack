/**
 * Calendar-day helpers for `TIMESTAMPTZ` columns (e.g. `transacted_at`).
 *
 * The app's users are in Brazil, so a "day" or "month" in a filter or report
 * means a day in America/Sao_Paulo — not in UTC (where Vercel and Postgres
 * run) and not in whatever zone the browser happens to be in.
 *
 * Calendar dates travel between client and server as "yyyy-MM-dd" strings
 * (see `formatDateOnly` in `@/lib/date-only`). The server turns them into
 * São Paulo day boundaries with `startOfAppDay`.
 *
 * Safe to import from both client and server code.
 */

export const APP_TIME_ZONE = "America/Sao_Paulo";

// Used only if the runtime's Intl lacks `timeZoneName: "longOffset"`.
// Brazil has had no DST since 2019, so São Paulo is UTC-3 all year.
const FALLBACK_OFFSET = "-03:00";

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real "yyyy-MM-dd" calendar date (rejects e.g. "2026-02-30"). */
export function isCalendarDate(value: string): boolean {
  const match = CALENDAR_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

/** Adds whole days to a "yyyy-MM-dd" date, independent of any time zone. */
export function addCalendarDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** UTC offset of São Paulo on the given calendar date, e.g. "-03:00". */
export function appTimeZoneOffset(date: string): string {
  try {
    // Noon UTC is mid-day in São Paulo, away from any midnight transition.
    const name = new Intl.DateTimeFormat("en-US", {
      timeZone: APP_TIME_ZONE,
      timeZoneName: "longOffset",
    })
      .formatToParts(new Date(`${date}T12:00:00Z`))
      .find((part) => part.type === "timeZoneName")?.value;
    if (name === "GMT") return "+00:00";
    const match = name && /^GMT([+-]\d{2}):(\d{2})$/.exec(name);
    if (match) return `${match[1]}:${match[2]}`;
  } catch {
    // Fall through to the fixed offset.
  }
  return FALLBACK_OFFSET;
}

/**
 * The instant São Paulo's calendar day `date` starts, as an ISO string with an
 * explicit offset: "2026-12-01" -> "2026-12-01T00:00:00-03:00".
 */
export function startOfAppDay(date: string): string {
  return `${date}T00:00:00${appTimeZoneOffset(date)}`;
}

/** The São Paulo calendar date ("yyyy-MM-dd") an instant falls on. */
export function appCalendarDate(instant: Date | string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(instant));
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** The São Paulo month ("yyyy-MM") an instant falls in. */
export function appMonthKey(instant: Date | string): string {
  return appCalendarDate(instant).slice(0, 7);
}
