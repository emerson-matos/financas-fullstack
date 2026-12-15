import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

let result: {
  data: unknown[] | null;
  error: null;
  count: number | null;
} = { data: [], error: null, count: 0 };

const query = {
  select: vi.fn(),
  is: vi.fn(),
  eq: vi.fn(),
  gte: vi.fn(),
  lt: vi.fn(),
  lte: vi.fn(),
  order: vi.fn(),
  range: vi.fn(),
  then: (resolve: (value: unknown) => void) => resolve(result),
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

beforeEach(() => {
  vi.clearAllMocks();
  result = { data: [], error: null, count: 0 };
  for (const fn of Object.values(query)) {
    if (vi.isMockFunction(fn)) fn.mockReturnValue(query);
  }
});

describe("GET /api/transactions list response shape", () => {
  it("returns { content, page } with the paging fields in order", async () => {
    result = { data: [{ id: "tx-1" }], error: null, count: 45 };

    const response = await get("?page=2&size=20");

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      JSON.stringify({
        data: {
          content: [{ id: "tx-1" }],
          page: { size: 20, total_elements: 45, total_pages: 3, number: 2 },
        },
        statusCode: 200,
      }),
    );
  });

  it("falls back to an empty page when Supabase returns null data and count", async () => {
    result = { data: null, error: null, count: null };

    const response = await get("");

    expect((await response.json()).data).toEqual({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    });
  });
});

describe("GET /api/transactions date range", () => {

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
