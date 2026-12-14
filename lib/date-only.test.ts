import { describe, expect, it } from "vitest";

import { formatDateOnly, parseDateOnly } from "./date-only";

describe("parseDateOnly", () => {
  it("parses a date-only string as local midnight on the same calendar day", () => {
    const date = parseDateOnly("2026-12-01");

    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(11);
    expect(date.getDate()).toBe(1);
    expect(date.getHours()).toBe(0);
  });

  it("passes Date and number values through", () => {
    const local = new Date(2026, 11, 1);

    expect(parseDateOnly(local).getTime()).toBe(local.getTime());
    expect(parseDateOnly(local.getTime()).getTime()).toBe(local.getTime());
  });
});

describe("formatDateOnly", () => {
  it("formats the local calendar day, not the UTC day", () => {
    // Local midnight: toISOString() would give the previous day east of UTC.
    expect(formatDateOnly(new Date(2026, 11, 1))).toBe("2026-12-01");
    // Late evening: toISOString() would give the next day west of UTC.
    expect(formatDateOnly(new Date(2026, 11, 31, 23, 30))).toBe("2026-12-31");
  });

  it("round-trips with parseDateOnly", () => {
    expect(formatDateOnly(parseDateOnly("2026-03-01"))).toBe("2026-03-01");
  });
});
