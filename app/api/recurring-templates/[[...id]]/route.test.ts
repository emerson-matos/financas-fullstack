import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// ---- mocks ----------------------------------------------------------------

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: "user-1" }),
}));

const mockSupabase = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn(),
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

// ---- helpers ---------------------------------------------------------------

async function list(query = "") {
  const { GET } = await import("./route");
  return GET(
    new NextRequest(`http://localhost/api/recurring-templates${query}`),
    { params: Promise.resolve({}) },
  );
}

// ---- tests -----------------------------------------------------------------

describe("GET /api/recurring-templates — list response shape", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReturnThis();
    mockSupabase.select.mockReturnThis();
    mockSupabase.order.mockReturnThis();
  });

  it("returns { content, page } with the paging fields in order", async () => {
    mockSupabase.range.mockResolvedValueOnce({
      data: [{ id: "tpl-1" }],
      error: null,
      count: 11,
    });

    const res = await list("?page=1&size=5");

    expect(res.status).toBe(200);
    expect(mockSupabase.range).toHaveBeenCalledWith(5, 9);
    expect(await res.text()).toBe(
      JSON.stringify({
        data: {
          content: [{ id: "tpl-1" }],
          page: { size: 5, total_elements: 11, total_pages: 3, number: 1 },
        },
        statusCode: 200,
      }),
    );
  });

  it("falls back to an empty page when Supabase returns null data and count", async () => {
    mockSupabase.range.mockResolvedValueOnce({
      data: null,
      error: null,
      count: null,
    });

    const res = await list();

    expect((await res.json()).data).toEqual({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    });
  });

  it("returns 500 when Supabase fails", async () => {
    mockSupabase.range.mockResolvedValueOnce({
      data: null,
      error: { message: "boom" },
      count: null,
    });

    const res = await list();

    expect(res.status).toBe(500);
  });
});
