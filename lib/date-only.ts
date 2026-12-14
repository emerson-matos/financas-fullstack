import { format, parseISO } from "date-fns";

/**
 * Helpers for Postgres `DATE` columns (calendar dates with no time or zone,
 * serialized as "yyyy-MM-dd").
 *
 * `new Date("2026-12-01")` parses a date-only string as UTC midnight, which in
 * UTC-3 (America/Sao_Paulo) is 30/11 at 21:00 — one day early. `parseISO`
 * parses it as local midnight instead, so the calendar day is preserved.
 *
 * Do not use these for `TIMESTAMPTZ` columns (e.g. `transacted_at`).
 */
export function parseDateOnly(value: string | number | Date): Date {
  return typeof value === "string" ? parseISO(value) : new Date(value);
}

/**
 * Serializes a Date as its local calendar date ("yyyy-MM-dd") for a `DATE`
 * column. Unlike `toISOString()`, this does not shift the day for users east
 * or west of UTC.
 */
export function formatDateOnly(date: Date): string {
  return format(date, "yyyy-MM-dd");
}
