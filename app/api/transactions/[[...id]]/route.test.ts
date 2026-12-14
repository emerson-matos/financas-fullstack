import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

const query = {
  select: vi.fn(),
  is: vi.fn(),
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

const get = (search: string) =>
  GET(new NextRequest(`http://localhost/api/transactions${search}`), {
    params: Promise.resolve({}),
  });

describe("GET /api/transactions date range", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const fn of Object.values(query)) {
      if (vi.isMockFunction(fn)) fn.mockReturnValue(query);
    }
  });

  it("filters whole São Paulo days with a half-open range", async () => {
    const response = await get("?start_date=2026-11-01&end_date=2026-11-30");

    expect(response.status).toBe(200);
    expect(query.gte).toHaveBeenCalledWith(
      "transacted_at",
      "2026-11-01T00:00:00-03:00",
    );
    // Includes all of 30/11 (until 23:59:59 local), not just up to 21:00.
    expect(query.lt).toHaveBeenCalledWith(
      "transacted_at",
      "2026-12-01T00:00:00-03:00",
    );
    expect(query.lte).not.toHaveBeenCalled();
  });

  it("rejects a full timestamp with a 400", async () => {
    const response = await get("?end_date=2026-12-01T02:59:59.999Z");

    expect(response.status).toBe(400);
    expect(query.lt).not.toHaveBeenCalled();
  });
});
