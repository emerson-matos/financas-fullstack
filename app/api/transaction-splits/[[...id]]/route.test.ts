import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: "user-1" }),
}));

const mockUpdate = vi.fn();
vi.mock("@/lib/supabase/queries", () => ({
  paginate: vi.fn(),
  findById: vi.fn(),
  create: vi.fn(),
  update: mockUpdate,
  deleteById: vi.fn(),
}));

async function put(body: object) {
  const { PUT } = await import("./route");
  return PUT(
    new NextRequest("http://localhost/api/transaction-splits/row-1", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: ["row-1"] }) },
  );
}

describe("PUT /api/transaction-splits/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdate.mockResolvedValue({ id: "row-1" });
  });

  it("writes only the body, since the table has no author columns", async () => {
    const res = await put({ amount: 25 });

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith("transaction_splits", "row-1", {
      amount: 25,
    });
  });
});
