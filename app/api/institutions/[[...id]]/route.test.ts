import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

import { requireAuth } from "@/lib/api/auth";

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: "user-1" }),
}));

const mockOrder = vi.fn();
const mockSupabase = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  order: mockOrder,
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

describe("GET /api/institutions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReturnThis();
    mockSupabase.select.mockReturnThis();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("returns every visible institution in the { content, page } shape", async () => {
    const rows = [
      { id: "i1", user_id: null, name: "Banco Inter", short_name: "Inter", code: "077", color: "#FF7A00" },
      { id: "i2", user_id: null, name: "Nubank", short_name: "Nubank", code: "260", color: "#820AD1" },
    ];
    mockOrder.mockResolvedValueOnce({ data: rows, error: null });

    const { GET } = await import("./route");
    const res = await GET(new NextRequest("http://localhost/api/institutions"));

    expect(res.status).toBe(200);
    expect(requireAuth).toHaveBeenCalled();
    expect(mockSupabase.from).toHaveBeenCalledWith("institutions");
    expect((await res.json()).data).toEqual({
      content: rows,
      page: { size: 2, total_elements: 2, total_pages: 1, number: 0 },
    });
  });

  it("answers 500 when the database fails", async () => {
    mockOrder.mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "boom" } });

    const { GET } = await import("./route");
    const res = await GET(new NextRequest("http://localhost/api/institutions"));

    expect(res.status).toBe(500);
  });
});
