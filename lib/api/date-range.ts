import { BadRequestAlertException } from "@/lib/api/errors";
import {
  addCalendarDays,
  isCalendarDate,
  startOfAppDay,
} from "@/lib/app-time-zone";

/**
 * Half-open timestamp bounds for a `TIMESTAMPTZ` column: `column >= gte` and
 * `column < lt`.
 */
export interface TimestampRange {
  gte?: string;
  lt?: string;
}

/**
 * Turns `start`/`end` query params into São Paulo day boundaries.
 *
 * API contract shared by every route that filters `transacted_at` (or the
 * timeline's `event_time`) by date:
 * - both params are calendar dates, "yyyy-MM-dd";
 * - both are inclusive and mean whole days in America/Sao_Paulo;
 * - so `start=2026-12-01&end=2026-12-31` matches
 *   `>= 2026-12-01T00:00:00-03:00` and `< 2027-01-01T00:00:00-03:00`.
 *
 * Anything else (e.g. a full ISO timestamp) is rejected with a 400 rather than
 * being handed to Postgres, which would read "2026-12-31" as UTC midnight and
 * silently drop most of the last day.
 */
export function parseDateRangeParams(
  start: string | null,
  end: string | null,
  entityName = "dateRange",
): TimestampRange {
  const range: TimestampRange = {};

  if (start) {
    if (!isCalendarDate(start)) {
      throw new BadRequestAlertException(
        `Invalid start date "${start}": expected yyyy-MM-dd`,
        entityName,
        "invaliddate",
      );
    }
    range.gte = startOfAppDay(start);
  }

  if (end) {
    if (!isCalendarDate(end)) {
      throw new BadRequestAlertException(
        `Invalid end date "${end}": expected yyyy-MM-dd`,
        entityName,
        "invaliddate",
      );
    }
    range.lt = startOfAppDay(addCalendarDays(end, 1));
  }

  return range;
}
