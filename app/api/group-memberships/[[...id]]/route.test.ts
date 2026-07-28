import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ---- mocks ----------------------------------------------------------------

const mockRequireAuth = vi.fn();
vi.mock("@/lib/api/auth", () => ({ requireAuth: mockRequireAuth }));

const mockFindById = vi.fn();
const mockUpdate = vi.fn();
vi.mock("@/lib/supabase/queries", () => ({
  paginate: vi.fn(),
  findById: mockFindById,
  create: vi.fn(),
  update: mockUpdate,
  deleteById: vi.fn(),
}));

// Supabase client builder — returns configurable membership result
let membershipRow: { user_role: string } | null = null;
const mockSupabase = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  single: vi.fn().mockImplementation(() =>
    Promise.resolve({ data: membershipRow, error: null }),
  ),
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

// ---- helpers ---------------------------------------------------------------

function makeRequest(body?: object) {
  return new NextRequest("http://localhost/api/group-memberships/membership-1", {
    method: "PUT",
    body: body ? JSON.stringify(body) : undefined,
    headers: { "content-type": "application/json" },
  });
}

const PARAMS = { params: Promise.resolve({ id: ["membership-1"] }) };

// ---- tests -----------------------------------------------------------------

describe("PUT /api/group-memberships/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReturnThis();
    mockSupabase.select.mockReturnThis();
    mockSupabase.eq.mockReturnThis();
  });

  it("returns 404 when the target membership does not exist", async () => {
    mockRequireAuth.mockResolvedValue({ userId: "user-1" });
    mockFindById.mockResolvedValue(null);

    const { PUT } = await import("./route");
    const res = await PUT(makeRequest({ user_role: "admin" }), PARAMS);
    expect(res.status).toBe(404);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns 403 when the caller is not a member of the target's group", async () => {
    mockRequireAuth.mockResolvedValue({ userId: "user-1" });
    mockFindById.mockResolvedValue({ id: "membership-1", group_id: "group-1", user_id: "other-user" });
    membershipRow = null;

    const { PUT } = await import("./route");
    const res = await PUT(makeRequest({ user_role: "admin" }), PARAMS);
    expect(res.status).toBe(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("returns 403 when the caller is a regular member (not admin)", async () => {
    mockRequireAuth.mockResolvedValue({ userId: "user-1" });
    mockFindById.mockResolvedValue({ id: "membership-1", group_id: "group-1", user_id: "other-user" });
    membershipRow = { user_role: "member" };

    const { PUT } = await import("./route");
    const res = await PUT(makeRequest({ user_role: "admin" }), PARAMS);
    expect(res.status).toBe(403);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("allows the update when the caller is an admin of the membership's group", async () => {
    mockRequireAuth.mockResolvedValue({ userId: "admin-1" });
    mockFindById.mockResolvedValue({ id: "membership-1", group_id: "group-1", user_id: "other-user" });
    membershipRow = { user_role: "admin" };
    mockUpdate.mockResolvedValue({ id: "membership-1", user_role: "admin" });

    const { PUT } = await import("./route");
    const res = await PUT(makeRequest({ user_role: "admin" }), PARAMS);
    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      "group_memberships",
      "membership-1",
      expect.objectContaining({ user_role: "admin", updated_by: "admin-1" }),
    );
  });
});
