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
    new NextRequest("http://localhost/api/categorization-jobs/row-1", {
      method: "PUT",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: ["row-1"] }) },
  );
}

describe("PUT /api/categorization-jobs/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdate.mockResolvedValue({ id: "row-1" });
  });

  it("records the editor in last_modified_by, the column the table has", async () => {
    const res = await put({ status: "COMPLETED" });

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith("transaction_categorization_jobs", "row-1", {
      status: "COMPLETED",
      last_modified_by: "user-1",
    });
  });

  it("ignores a last_modified_by sent by the client", async () => {
    await put({ status: "COMPLETED", last_modified_by: "other-user" });

    expect(mockUpdate.mock.calls[0][2].last_modified_by).toBe("user-1");
  });
});
