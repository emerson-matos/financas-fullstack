import { describe, expect, it } from "vitest";

import {
  addCalendarDays,
  appCalendarDate,
  appMonthKey,
  appTimeZoneOffset,
  isCalendarDate,
  startOfAppDay,
} from "./app-time-zone";

describe("isCalendarDate", () => {
  it("accepts real yyyy-MM-dd dates", () => {
    expect(isCalendarDate("2026-12-01")).toBe(true);
    expect(isCalendarDate("2028-02-29")).toBe(true);
  });

  it("rejects impossible days and other formats", () => {
    expect(isCalendarDate("2026-02-30")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
    expect(isCalendarDate("2026-12-01T03:00:00.000Z")).toBe(false);
    expect(isCalendarDate("20261201")).toBe(false);
    expect(isCalendarDate("")).toBe(false);
  });
});

describe("addCalendarDays", () => {
  it("rolls over months and years", () => {
    expect(addCalendarDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addCalendarDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("startOfAppDay", () => {
  it("is midnight in São Paulo (UTC-3), whatever the runtime zone", () => {
    expect(appTimeZoneOffset("2026-12-01")).toBe("-03:00");
    expect(startOfAppDay("2026-12-01")).toBe("2026-12-01T00:00:00-03:00");
    expect(new Date(startOfAppDay("2026-12-01")).toISOString()).toBe(
      "2026-12-01T03:00:00.000Z",
    );
  });
});

describe("appCalendarDate / appMonthKey", () => {
  it("uses the São Paulo day, not the UTC or runtime-local day", () => {
    // 22:30 on 30/11 in São Paulo is already 01/12 in UTC.
    expect(appCalendarDate("2026-12-01T01:30:00Z")).toBe("2026-11-30");
    expect(appMonthKey("2026-12-01T01:30:00Z")).toBe("2026-11");
    // 00:00 on 01/12 in São Paulo.
    expect(appCalendarDate("2026-12-01T00:00:00-03:00")).toBe("2026-12-01");
    expect(appMonthKey(new Date("2027-01-01T02:59:59Z"))).toBe("2026-12");
  });
});
