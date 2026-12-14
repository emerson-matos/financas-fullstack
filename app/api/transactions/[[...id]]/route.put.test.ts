import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const { mockRequireAuth, mockUpdate } = vi.hoisted(() => ({
  mockRequireAuth: vi.fn(),
  mockUpdate: vi.fn(),
}));

vi.mock("@/lib/api/auth", () => ({ requireAuth: mockRequireAuth }));
vi.mock("@/lib/supabase/queries", () => ({
  create: vi.fn(),
  update: mockUpdate,
  deleteById: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

import { PUT } from "./route";

const PARAMS = { params: Promise.resolve({ id: ["tx-1"] }) };

function putRequest(body: object) {
  return new NextRequest("http://localhost/api/transactions/tx-1", {
    method: "PUT",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

// Exactly what lib/services/transactions.ts#updateTransaction sends.
const clientPayload = {
  name: "Mercado",
  description: "Compras",
  currency: "BRL",
  kind: "DEBIT",
  transacted_at: "2026-12-14T15:30:00.000Z",
  amount: 120.5,
  account: { id: "acc-1" },
  category: { id: "cat-1" },
  group_id: undefined,
};

describe("PUT /api/transactions/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuth.mockResolvedValue({ userId: "user-1" });
    mockUpdate.mockImplementation(async (_t, id, data) => ({ id, ...data }));
  });

  it("maps account/category objects to their id columns", async () => {
    const res = await PUT(putRequest(clientPayload), PARAMS);

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith("transactions", "tx-1", {
      name: "Mercado",
      description: "Compras",
      currency: "BRL",
      kind: "DEBIT",
      transacted_at: "2026-12-14T15:30:00.000Z",
      amount: -120.5, // DEBIT is stored negative
      account_id: "acc-1",
      category_id: "cat-1",
      last_modified_by: "user-1",
    });
  });

  it("clears the category when the client sends category: null", async () => {
    await PUT(putRequest({ ...clientPayload, category: null }), PARAMS);

    expect(mockUpdate.mock.calls[0][2]).toMatchObject({ category_id: null });
  });

  it("does not let the client write arbitrary columns", async () => {
    await PUT(
      putRequest({
        ...clientPayload,
        id: "other-tx",
        created_by: "attacker",
        deactivated_at: "2026-01-01T00:00:00Z",
        last_modified_by: "attacker",
        related_transaction_id: "x",
      }),
      PARAMS,
    );

    const data = mockUpdate.mock.calls[0][2];
    expect(data).not.toHaveProperty("id");
    expect(data).not.toHaveProperty("created_by");
    expect(data).not.toHaveProperty("deactivated_at");
    expect(data).not.toHaveProperty("related_transaction_id");
    expect(data).not.toHaveProperty("account");
    expect(data).not.toHaveProperty("category");
    expect(data.last_modified_by).toBe("user-1");
  });

  it("supports partial updates without touching other columns", async () => {
    await PUT(putRequest({ name: "Só o nome" }), PARAMS);

    expect(mockUpdate.mock.calls[0][2]).toEqual({
      name: "Só o nome",
      last_modified_by: "user-1",
    });
  });
});
