import { describe, expect, it } from "vitest";

import { ofxTransactedAt, parseOfxDate } from "./ofx-date";

describe("parseOfxDate", () => {
  it("keeps the calendar day the bank wrote, in its own offset", () => {
    // What ofx-data-extractor returns for DTPOSTED (time and offset dropped).
    expect(parseOfxDate("2026-12-01")).toBe("2026-12-01");
    // Raw values: the day is never moved by converting to UTC.
    expect(parseOfxDate("20261201")).toBe("2026-12-01");
    expect(parseOfxDate("20261201233000[-3:BRT]")).toBe("2026-12-01");
    expect(parseOfxDate("20261201000000.000[+9:JST]")).toBe("2026-12-01");
  });

  it("rejects impossible days that new Date() would roll over", () => {
    expect(() => parseOfxDate("20260230")).toThrow("Invalid date values");
    expect(() => parseOfxDate("2026-02-30")).toThrow("Invalid date values");
  });

  it("rejects malformed values", () => {
    expect(() => parseOfxDate("")).toThrow();
    expect(() => parseOfxDate("2026")).toThrow("Invalid OFX date format");
  });
});

describe("ofxTransactedAt", () => {
  it("stores the start of the posting day in São Paulo", () => {
    const value = ofxTransactedAt("2026-12-01");

    expect(value).toBe("2026-12-01T00:00:00-03:00");
    // Not UTC midnight, which is 21:00 on 30/11 in São Paulo.
    expect(new Date(value).toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
});
