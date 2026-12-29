import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ---- mocks ----------------------------------------------------------------

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: "user-1" }),
}));

const mockUpdate = vi.fn();
const mockDeleteById = vi.fn();
vi.mock("@/lib/supabase/queries", () => ({
  update: mockUpdate,
  deleteById: mockDeleteById,
}));

// RLS-blocking supabase mock: single() returns null data + PGRST116
const mockSingle = vi.fn();
const mockSupabase = {
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  is: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 }),
  single: mockSingle,
  maybeSingle: vi.fn(),
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue(mockSupabase),
}));

// ---- helpers ---------------------------------------------------------------

function makeParams(id: string) {
  return { params: Promise.resolve({ id: [id] }) };
}

// ---- tests -----------------------------------------------------------------

describe("GET /api/accounts/:id — cross-user isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReturnThis();
    mockSupabase.select.mockReturnThis();
    mockSupabase.eq.mockReturnThis();
  });

  it("returns 404 when RLS blocks access to another user's account", async () => {
    // Simulate RLS filtering out the row (PGRST116 = row not found after RLS)
    mockSingle.mockResolvedValue({ data: null, error: { code: "PGRST116" } });

    const { GET } = await import("./route");
    const req = new NextRequest("http://localhost/api/accounts/other-user-account-id");
    const res = await GET(req, makeParams("other-user-account-id"));

    expect(res.status).toBe(404);
  });
});

describe("PUT /api/accounts/:id — cross-user isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 404 when update target belongs to another user (RLS blocks)", async () => {
    mockUpdate.mockRejectedValue({ code: "PGRST116", message: "Not found" });

    const { PUT } = await import("./route");
    const req = new NextRequest("http://localhost/api/accounts/other-acc", {
      method: "PUT",
      body: JSON.stringify({ identification: "Evil rename" }),
      headers: { "content-type": "application/json" },
    });
    const res = await PUT(req, makeParams("other-acc"));

    expect(res.status).not.toBe(200);
  });
});

describe("DELETE /api/accounts/:id — cross-user isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 404 when delete target belongs to another user (RLS blocks)", async () => {
    mockDeleteById.mockRejectedValue({ code: "PGRST116", message: "Not found" });

    const { DELETE } = await import("./route");
    const req = new NextRequest("http://localhost/api/accounts/other-acc", {
      method: "DELETE",
    });
    const res = await DELETE(req, makeParams("other-acc"));

    expect(res.status).not.toBe(204);
  });
});

describe("GET /api/accounts — list response shape", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReturnThis();
    mockSupabase.select.mockReturnThis();
    mockSupabase.is.mockReturnThis();
    mockSupabase.order.mockReturnThis();
  });

  it("returns { content, page } with the paging fields in order", async () => {
    mockSupabase.range.mockResolvedValueOnce({
      data: [{ id: "acc-1" }],
      error: null,
      count: 3,
    });

    const { GET } = await import("./route");
    const res = await GET(
      new NextRequest("http://localhost/api/accounts?page=1&size=2"),
      { params: Promise.resolve({}) },
    );

    expect(res.status).toBe(200);
    expect(await res.text()).toBe(
      JSON.stringify({
        data: {
          content: [{ id: "acc-1" }],
          page: { size: 2, total_elements: 3, total_pages: 2, number: 1 },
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

    const { GET } = await import("./route");
    const res = await GET(new NextRequest("http://localhost/api/accounts"), {
      params: Promise.resolve({}),
    });

    expect((await res.json()).data).toEqual({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    });
  });
});

function jsonRequest(url: string, method: string, body: unknown) {
  return new NextRequest(url, {
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

describe("POST /api/accounts — validation and errors", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReturnThis();
    mockSupabase.select.mockReturnThis();
    mockSupabase.insert.mockReturnThis();
    mockSupabase.eq.mockReturnThis();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("answers 409 with a clear message when the name is already used", async () => {
    mockSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "23505", message: "duplicate key value" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Nubank",
        kind: "CHECKING",
        currency: "BRL",
      }),
    );

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.errorKey).toBe("duplicate_account");
    expect(body.error).toContain('"Nubank"');
  });

  it.each([
    [
      "cash",
      { kind: "CASH" },
      'Você já tem uma carteira chamada "Nubank". Use outro nome.',
    ],
    [
      "no bank",
      { kind: "CHECKING" },
      'Você já tem uma conta ou cartão chamado "Nubank" sem banco, com esse tipo. Use outro nome.',
    ],
    [
      "a bank",
      { kind: "CHECKING", institution_id: "11111111-1111-4111-8111-111111111111" },
      'Você já tem uma conta ou cartão chamado "Nubank" nesse banco com esse tipo. Use outro nome.',
    ],
  ])("words the 409 for %s", async (_label, fields, message) => {
    // Only a bank is looked up (queued values would leak to later tests).
    if ("institution_id" in fields) {
      mockSupabase.maybeSingle.mockResolvedValueOnce({
        data: { id: fields.institution_id },
        error: null,
      });
    }
    mockSingle.mockResolvedValueOnce({
      data: null,
      error: { code: "23505", message: "duplicate key value" },
    });

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Nubank",
        ...fields,
      }),
    );

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(message);
  });

  it("answers 400 when the name is too short", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "N",
        kind: "CHECKING",
      }),
    );

    expect(res.status).toBe(400);
    expect(mockSupabase.insert).not.toHaveBeenCalled();
  });

  it("answers 400 on a body that is not JSON", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      new NextRequest("http://localhost/api/accounts", {
        method: "POST",
        body: "not json",
      }),
    );

    expect(res.status).toBe(400);
  });

  it("drops fields the client may not set and clears card fields for other types", async () => {
    mockSingle
      .mockResolvedValueOnce({ data: { id: "acc-1", currency: "BRL" }, error: null })
      .mockResolvedValueOnce({ data: { id: "acc-1" }, error: null });

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "  Nubank Conta ",
        kind: "CHECKING",
        currency: "BRL",
        credit_limit: 0,
        bill_closing_day: 5,
        bill_due_day: 15,
        id: "forged-id",
        user_id: "someone-else",
        deactivated_at: "2026-01-01",
      }),
    );

    expect(res.status).toBe(201);
    expect(mockSupabase.insert).toHaveBeenCalledWith({
      identification: "Nubank Conta",
      kind: "CHECKING",
      currency: "BRL",
      credit_limit: null,
      bill_closing_day: null,
      bill_due_day: null,
      user_id: "user-1",
      created_by: "user-1",
    });
  });

  it("still accepts an account without a type", async () => {
    mockSingle
      .mockResolvedValueOnce({ data: { id: "acc-2", currency: "BRL" }, error: null })
      .mockResolvedValueOnce({ data: { id: "acc-2" }, error: null });

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Conta antiga",
      }),
    );

    expect(res.status).toBe(201);
    expect(mockSupabase.insert).toHaveBeenCalledWith(
      expect.objectContaining({ identification: "Conta antiga", currency: "BRL" }),
    );
  });

  it("removes the new account when its starting balance can't be saved", async () => {
    mockSingle.mockResolvedValueOnce({
      data: { id: "acc-3", currency: "BRL" },
      error: null,
    });
    mockSupabase.insert
      .mockReturnValueOnce(mockSupabase)
      .mockResolvedValueOnce({ error: { code: "23514", message: "check" } });
    mockDeleteById.mockResolvedValueOnce(undefined);

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Com saldo",
        kind: "CHECKING",
        initial_amount: 100,
      }),
    );

    expect(res.status).toBe(500);
    expect(mockDeleteById).toHaveBeenCalledWith("user_accounts", "acc-3");
  });
});

describe("PUT /api/accounts/:id — payload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("writes last_modified_by and only the account's own columns", async () => {
    mockUpdate.mockResolvedValueOnce({ id: "acc-1" });

    const { PUT } = await import("./route");
    const res = await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        identification: "Nubank Conta",
        kind: "CHECKING",
        currency: "BRL",
        initial_amount: 0,
        updated_by: "x",
        user_id: "someone-else",
      }),
      makeParams("acc-1"),
    );

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith("user_accounts", "acc-1", {
      identification: "Nubank Conta",
      kind: "CHECKING",
      currency: "BRL",
      credit_limit: null,
      bill_closing_day: null,
      bill_due_day: null,
      last_modified_by: "user-1",
    });
  });

  it("keeps card fields for a credit card", async () => {
    mockUpdate.mockResolvedValueOnce({ id: "acc-1" });

    const { PUT } = await import("./route");
    await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        identification: "Nubank",
        kind: "CREDIT_CARD",
        credit_limit: 5000,
        bill_closing_day: 3,
        bill_due_day: 10,
      }),
      makeParams("acc-1"),
    );

    expect(mockUpdate).toHaveBeenCalledWith(
      "user_accounts",
      "acc-1",
      expect.objectContaining({
        credit_limit: 5000,
        bill_closing_day: 3,
        bill_due_day: 10,
      }),
    );
  });

  it("answers 409 when the new name is already used", async () => {
    mockUpdate.mockRejectedValueOnce({ code: "23505", message: "duplicate" });

    const { PUT } = await import("./route");
    const res = await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        identification: "Nubank",
      }),
      makeParams("acc-1"),
    );

    expect(res.status).toBe(409);
    expect((await res.json()).errorKey).toBe("duplicate_account");
  });
});

describe("DELETE /api/accounts/:id — account in use", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("answers 409 explaining that the account has transactions", async () => {
    mockDeleteById.mockRejectedValueOnce({ code: "23503", message: "fk" });

    const { DELETE } = await import("./route");
    const res = await DELETE(
      new NextRequest("http://localhost/api/accounts/acc-1", { method: "DELETE" }),
      makeParams("acc-1"),
    );

    expect(res.status).toBe(409);
    expect((await res.json()).errorKey).toBe("account_has_transactions");
  });
});

const NUBANK_ID = "3f1c2a4e-8b7d-4c1a-9e2f-6a5b4c3d2e1f";

describe("accounts and banks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.from.mockReturnThis();
    mockSupabase.select.mockReturnThis();
    mockSupabase.insert.mockReturnThis();
    mockSupabase.eq.mockReturnThis();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("creates an account linked to a bank the user can see", async () => {
    mockSupabase.maybeSingle.mockResolvedValueOnce({ data: { id: NUBANK_ID }, error: null });
    mockSingle
      .mockResolvedValueOnce({ data: { id: "acc-5", currency: "BRL" }, error: null })
      .mockResolvedValueOnce({ data: { id: "acc-5" }, error: null });

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Nubank Conta",
        kind: "CHECKING",
        institution_id: NUBANK_ID,
      }),
    );

    expect(res.status).toBe(201);
    expect(mockSupabase.from).toHaveBeenCalledWith("institutions");
    expect(mockSupabase.insert).toHaveBeenCalledWith(
      expect.objectContaining({ institution_id: NUBANK_ID }),
    );
  });

  it("answers 400 for a bank the user can't see, without inserting", async () => {
    mockSupabase.maybeSingle.mockResolvedValueOnce({ data: null, error: null });

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Conta X",
        kind: "CHECKING",
        institution_id: NUBANK_ID,
      }),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Banco inválido");
    expect(mockSupabase.insert).not.toHaveBeenCalled();
  });

  it("answers 400 when institution_id is not a uuid", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Conta X",
        kind: "CHECKING",
        institution_id: "x",
      }),
    );

    expect(res.status).toBe(400);
  });

  it("checks the bank on update too", async () => {
    // First the account's current type, then the bank lookup.
    mockSupabase.maybeSingle
      .mockResolvedValueOnce({ data: { kind: "CHECKING" }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });

    const { PUT } = await import("./route");
    const res = await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        institution_id: NUBANK_ID,
      }),
      makeParams("acc-1"),
    );

    expect(res.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("stores no bank on a new cash account", async () => {
    mockSingle
      .mockResolvedValueOnce({ data: { id: "acc-6", currency: "BRL" }, error: null })
      .mockResolvedValueOnce({ data: { id: "acc-6" }, error: null });

    const { POST } = await import("./route");
    const res = await POST(
      jsonRequest("http://localhost/api/accounts", "POST", {
        identification: "Carteira",
        kind: "CASH",
        institution_id: NUBANK_ID,
      }),
    );

    expect(res.status).toBe(201);
    expect(mockSupabase.insert).toHaveBeenCalledWith(
      expect.objectContaining({ institution_id: null }),
    );
    // No bank to check.
    expect(mockSupabase.from).not.toHaveBeenCalledWith("institutions");
  });

  it("drops the bank when an update makes the account cash", async () => {
    mockUpdate.mockResolvedValueOnce({ id: "acc-1" });

    const { PUT } = await import("./route");
    const res = await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        kind: "CASH",
        institution_id: NUBANK_ID,
      }),
      makeParams("acc-1"),
    );

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(
      "user_accounts",
      "acc-1",
      expect.objectContaining({ kind: "CASH", institution_id: null }),
    );
  });

  it("drops the bank when only the kind changes to cash", async () => {
    mockUpdate.mockResolvedValueOnce({ id: "acc-1" });

    const { PUT } = await import("./route");
    await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        kind: "CASH",
      }),
      makeParams("acc-1"),
    );

    expect(mockUpdate).toHaveBeenCalledWith(
      "user_accounts",
      "acc-1",
      expect.objectContaining({ institution_id: null }),
    );
  });

  it("ignores a bank sent alone for an account that is cash", async () => {
    mockSupabase.maybeSingle.mockResolvedValueOnce({
      data: { kind: "CASH" },
      error: null,
    });
    mockUpdate.mockResolvedValueOnce({ id: "acc-1" });

    const { PUT } = await import("./route");
    const res = await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        institution_id: NUBANK_ID,
      }),
      makeParams("acc-1"),
    );

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith("user_accounts", "acc-1", {
      institution_id: null,
      last_modified_by: "user-1",
    });
  });

  it("keeps a bank sent alone for a checking account", async () => {
    mockSupabase.maybeSingle
      .mockResolvedValueOnce({ data: { kind: "CHECKING" }, error: null })
      .mockResolvedValueOnce({ data: { id: NUBANK_ID }, error: null });
    mockUpdate.mockResolvedValueOnce({ id: "acc-1" });

    const { PUT } = await import("./route");
    await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        institution_id: NUBANK_ID,
      }),
      makeParams("acc-1"),
    );

    expect(mockUpdate).toHaveBeenCalledWith("user_accounts", "acc-1", {
      institution_id: NUBANK_ID,
      last_modified_by: "user-1",
    });
  });

  it("lets an update clear the bank", async () => {
    mockUpdate.mockResolvedValueOnce({ id: "acc-1" });

    const { PUT } = await import("./route");
    const res = await PUT(
      jsonRequest("http://localhost/api/accounts/acc-1", "PUT", {
        institution_id: null,
      }),
      makeParams("acc-1"),
    );

    expect(res.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith("user_accounts", "acc-1", {
      institution_id: null,
      last_modified_by: "user-1",
    });
  });
});
