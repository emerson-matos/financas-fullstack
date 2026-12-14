import { isCalendarDate, startOfAppDay } from "@/lib/app-time-zone";

/**
 * Returns the posting date of an OFX `DTPOSTED` value as "yyyy-MM-dd".
 *
 * `ofx-data-extractor` (`getContent()`) already reduces `DTPOSTED` to
 * "yyyy-MM-dd" by slicing the date digits; the time and the `[offset:TZ]`
 * suffix are dropped. Those digits are the calendar day in the bank's own
 * declared offset, so the day is never moved by a UTC conversion. A raw
 * "YYYYMMDD[HHMMSS[.XXX]][[offset:TZ]]" value (e.g. one the library left
 * untouched) is read the same way.
 */
export function parseOfxDate(dateStr: string): string {
  if (!dateStr) {
    throw new Error("Date string is required");
  }

  let date: string;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    date = dateStr;
  } else if (/^\d{8}/.test(dateStr)) {
    date = `${dateStr.slice(0, 4)}-${dateStr.slice(4, 6)}-${dateStr.slice(6, 8)}`;
  } else {
    throw new Error(`Invalid OFX date format: ${dateStr}`);
  }

  // Rejects impossible days such as 2026-02-30, which `new Date()` rolls over.
  if (!isCalendarDate(date)) {
    throw new Error(`Invalid date values: ${date}`);
  }

  return date;
}

/**
 * `transacted_at` for an imported OFX transaction: the start of its posting
 * day in São Paulo, e.g. "2026-12-01" -> "2026-12-01T00:00:00-03:00".
 *
 * The import route runs on the server (UTC on Vercel), so neither
 * `new Date("yyyy-mm-dd")` (UTC midnight = 21:00 the previous day in São
 * Paulo) nor server-local time can be used. Start of day is the same instant
 * the importer has written for date-only OFX values since `transacted_at`
 * became a timestamp ("T00:00:00-03"), so the duplicate index on
 * (account_id, transacted_at, amount, name) keeps matching re-imports.
 */
export function ofxTransactedAt(dtPosted: string): string {
  return startOfAppDay(parseOfxDate(dtPosted));
}
