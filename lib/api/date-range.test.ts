import { describe, expect, it } from "vitest";

import { BadRequestAlertException } from "./errors";
import { parseDateRangeParams } from "./date-range";

describe("parseDateRangeParams", () => {
  it("turns inclusive calendar days into a half-open São Paulo range", () => {
    expect(parseDateRangeParams("2026-12-01", "2026-12-31")).toEqual({
      gte: "2026-12-01T00:00:00-03:00",
      lt: "2027-01-01T00:00:00-03:00",
    });
  });

  it("covers the whole last day, up to 23:59:59 in São Paulo", () => {
    const { lt } = parseDateRangeParams(null, "2026-11-30");
    const lastSecond = new Date("2026-11-30T23:59:59-03:00");
    const nextDay = new Date("2026-12-01T00:00:00-03:00");

    expect(lastSecond.getTime()).toBeLessThan(new Date(lt!).getTime());
    expect(nextDay.getTime()).toBe(new Date(lt!).getTime());
  });

  it("omits bounds that were not given", () => {
    expect(parseDateRangeParams(null, null)).toEqual({});
    expect(parseDateRangeParams("2026-12-01", null)).toEqual({
      gte: "2026-12-01T00:00:00-03:00",
    });
  });

  it("rejects timestamps and impossible dates with a 400", () => {
    expect(() =>
      parseDateRangeParams("2026-12-01T03:00:00.000Z", null),
    ).toThrow(BadRequestAlertException);
    expect(() => parseDateRangeParams(null, "2026-02-30")).toThrow(
      BadRequestAlertException,
    );
  });
});
