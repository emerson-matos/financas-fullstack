import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

let rows: unknown[] = [];

const query = {
  select: vi.fn(),
  is: vi.fn(),
  gte: vi.fn(),
  lt: vi.fn(),
  lte: vi.fn(),
  then: (resolve: (value: unknown) => void) =>
    resolve({ data: rows, error: null }),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => Promise.resolve({ from: () => query })),
}));

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn(() => Promise.resolve({ userId: "user-123" })),
}));

const get = (search: string) =>
  GET(new NextRequest(`http://localhost/api/reports/monthly-summary${search}`));

describe("GET /api/reports/monthly-summary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rows = [];
    for (const fn of Object.values(query)) {
      if (vi.isMockFunction(fn)) fn.mockReturnValue(query);
    }
  });

  it("filters whole São Paulo days with a half-open range", async () => {
    await get("?start_date=2026-06-01&end_date=2026-11-30");

    expect(query.gte).toHaveBeenCalledWith(
      "transacted_at",
      "2026-06-01T00:00:00-03:00",
    );
    expect(query.lt).toHaveBeenCalledWith(
      "transacted_at",
      "2026-12-01T00:00:00-03:00",
    );
    expect(query.lte).not.toHaveBeenCalled();
  });

  it("buckets transactions by São Paulo month, not the server's month", async () => {
    rows = [
      // 22:30 on 30/11 in São Paulo (already 01/12 in UTC, where Vercel runs)
      { amount: -50, transacted_at: "2026-12-01T01:30:00+00:00", kind: "DEBIT", category: { name: "Mercado" } },
      // 00:00 on 01/12 in São Paulo
      { amount: -20, transacted_at: "2026-12-01T03:00:00+00:00", kind: "DEBIT", category: { name: "Mercado" } },
    ];

    const response = await get("");
    const { data } = await response.json();

    expect(data.map((m: { month: string }) => m.month)).toEqual([
      "2026-11",
      "2026-12",
    ]);
    expect(data[0].total_expense).toBe(50);
    expect(data[1].total_expense).toBe(20);
  });
});
