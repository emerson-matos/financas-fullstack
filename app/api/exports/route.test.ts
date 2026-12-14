
import { describe, expect, it, vi, beforeEach } from "vitest";
import { GET } from "./route";
import { NextRequest } from "next/server";

// Mock dependencies
const mockFrom = vi.fn();
const mockSupabase = {
  from: mockFrom,
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => Promise.resolve(mockSupabase)),
}));

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn(() => Promise.resolve({ userId: "user-123" })),
}));

describe("Export API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should return CSV export for transactions by default", async () => {
    // Mock Supabase response - now uses 'identification' for accounts
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      then: (resolve: (value: unknown) => void) =>
        resolve({
          data: [
            { id: "1", name: "t1", amount: 100, account: { id: "a1", identification: "Bank" }, category: { id: "c1", name: "Food" } },
            { id: "2", name: "t2", amount: 200, account: { id: "a2", identification: "Cash" }, category: { id: "c2", name: "Work" } },
          ],
          error: null,
        }),
    });

    const request = new NextRequest("http://localhost/api/exports?type=transactions&format=csv");
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv");
    expect(response.headers.get("Content-Disposition")).toContain("transactions_export");

    const text = await response.text();
    // Headers are dynamic based on object keys order, but let's check values exist
    expect(text).toContain('"100"');
    expect(text).toContain('"Bank"');
    expect(text).toContain('"Food"');
    expect(text).toContain('"200"');
    expect(text).toContain('"Cash"');
    expect(text).toContain('"Work"');
  });

  it("should return JSON export for accounts", async () => {
    mockFrom.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      then: (resolve: (value: unknown) => void) =>
        resolve({
          data: [{ id: "acc-1", identification: "Savings" }],
          error: null,
        }),
    });

    const request = new NextRequest("http://localhost/api/exports?type=accounts&format=json");
    const response = await GET(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/json");

    const json = await response.json();
    expect(json).toHaveLength(1);
    expect(json[0].identification).toBe("Savings");
  });

  it("should handle invalid export types", async () => {
    const request = new NextRequest("http://localhost/api/exports?type=invalid");
    const response = await GET(request);

    expect(response.status).toBe(400);
  });

  it("filters transactions by whole São Paulo days with a half-open range", async () => {
    const query = {
      select: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      gte: vi.fn().mockReturnThis(),
      lt: vi.fn().mockReturnThis(),
      lte: vi.fn().mockReturnThis(),
      then: (resolve: (value: unknown) => void) =>
        resolve({ data: [], error: null }),
    };
    mockFrom.mockReturnValue(query);

    const response = await GET(
      new NextRequest(
        "http://localhost/api/exports?type=transactions&format=json&startDate=2026-12-01&endDate=2026-12-31",
      ),
    );

    expect(response.status).toBe(200);
    expect(query.gte).toHaveBeenCalledWith(
      "transacted_at",
      "2026-12-01T00:00:00-03:00",
    );
    // All of 31/12 is included, not only up to 21:00 (UTC midnight).
    expect(query.lt).toHaveBeenCalledWith(
      "transacted_at",
      "2027-01-01T00:00:00-03:00",
    );
    expect(query.lte).not.toHaveBeenCalled();
  });

  it("names the file after the São Paulo date, not the UTC date", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 22:00 on 31/12 in São Paulo is already 01/01 in UTC.
    vi.setSystemTime(new Date("2027-01-01T01:00:00Z"));
    try {
      mockFrom.mockReturnValue({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        then: (resolve: (value: unknown) => void) =>
          resolve({ data: [], error: null }),
      });

      const response = await GET(
        new NextRequest("http://localhost/api/exports?type=accounts&format=json"),
      );

      expect(response.headers.get("Content-Disposition")).toContain(
        "accounts_export_2026-12-31.json",
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
