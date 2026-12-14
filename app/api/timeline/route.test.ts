import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

const query = {
  select: vi.fn(),
  eq: vi.fn(),
  gte: vi.fn(),
  lt: vi.fn(),
  lte: vi.fn(),
  order: vi.fn(),
  range: vi.fn(),
  then: (resolve: (value: unknown) => void) =>
    resolve({ data: [], error: null, count: 0 }),
};

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => Promise.resolve({ from: () => query })),
}));

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn(() => Promise.resolve({ userId: "user-123" })),
}));

describe("GET /api/timeline date range", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const fn of Object.values(query)) {
      if (vi.isMockFunction(fn)) fn.mockReturnValue(query);
    }
  });

  it("filters event_time by whole São Paulo days with a half-open range", async () => {
    const response = await GET(
      new NextRequest(
        "http://localhost/api/timeline?start_date=2026-12-31&end_date=2026-12-31",
      ),
    );

    expect(response.status).toBe(200);
    expect(query.gte).toHaveBeenCalledWith(
      "event_time",
      "2026-12-31T00:00:00-03:00",
    );
    expect(query.lt).toHaveBeenCalledWith(
      "event_time",
      "2027-01-01T00:00:00-03:00",
    );
    expect(query.lte).not.toHaveBeenCalled();
  });
});
