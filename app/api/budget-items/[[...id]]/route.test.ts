import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ---- mocks ----------------------------------------------------------------

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: "user-1" }),
}));

// Minimal PostgREST stand-in: records every builder call and, like the real
// API, fails the request when a filter names a column budget_items lacks.
const BUDGET_ITEM_COLUMNS = new Set([
  "id",
  "budget_id",
  "category_id",
  "amount",
  "created_at",
  "updated_at",
  "created_by",
  "last_modified_by",
  // embedded-resource filters from the budgets!inner() join
  "budgets.user_id",
  "budgets.deactivated_at",
]);

type Call = [method: string, ...args: unknown[]];
let calls: Call[] = [];

function makeQuery() {
  const result = () => {
    const bad = calls.find(
      ([method, column]) =>
        ["eq", "is", "order", "gte", "lte", "gt", "lt"].includes(method) &&
        !BUDGET_ITEM_COLUMNS.has(column as string),
    );
    if (bad) {
      return {
        data: null,
        count: null,
        error: {
          code: "42703",
          message: `column budget_items.${bad[1]} does not exist`,
        },
      };
    }
    return {
      data: [{ id: "item-1", budget_id: "b-1", category_id: "c-1", amount: 10 }],
      count: 1,
      error: null,
    };
  };

  const builder: Record<string, unknown> = {};
  for (const method of ["select", "eq", "is", "order", "range"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args]);
      return builder;
    };
  }
  builder.then = (resolve: (value: unknown) => unknown) => resolve(result());
  return builder;
}

const mockSupabase = {
  from: vi.fn((table: string) => {
    calls.push(["from", table]);
    return makeQuery();
  }),
};
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => mockSupabase),
}));

vi.mock("@/lib/supabase/queries", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabase/queries")>()),
  findById: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  deleteById: vi.fn(),
}));

const noId = { params: Promise.resolve({ id: undefined }) };

async function list(query = "") {
  const { GET } = await import("./route");
  return GET(new NextRequest(`http://localhost/api/budget-items${query}`), noId);
}

// ---- tests -----------------------------------------------------------------

describe("GET /api/budget-items (list)", () => {
  beforeEach(() => {
    calls = [];
    vi.clearAllMocks();
  });

  it("returns 200 with a page of items in the shared {content, page} shape", async () => {
    const res = await list();

    expect(res.status).toBe(200);
    const body = await res.json();
    // Same shape as /api/budgets and /api/transactions.
    expect(body.data).toEqual({
      content: [expect.objectContaining({ id: "item-1" })],
      page: { size: 20, total_elements: 1, total_pages: 1, number: 0 },
    });
  });

  it("reports the requested page in the page info", async () => {
    const res = await list("?page=2&size=5");

    const body = await res.json();
    expect(body.data.page).toEqual({
      size: 5,
      total_elements: 1,
      total_pages: 1,
      number: 2,
    });
  });

  it("only filters on real columns (no stray `order` filter)", async () => {
    const res = await list("?sort=amount,desc");

    expect(res.status).toBe(200);
    expect(calls).not.toContainEqual(["eq", "order", expect.anything()]);
    expect(calls).toContainEqual(["order", "amount", { ascending: false }]);
  });

  it("scopes the list to the current user's active budgets", async () => {
    await list();

    expect(calls).toContainEqual(["from", "budget_items"]);
    expect(calls).toContainEqual([
      "select",
      expect.stringMatching(/budgets!inner\(\)/),
      { count: "exact" },
    ]);
    expect(calls).toContainEqual(["eq", "budgets.user_id", "user-1"]);
    expect(calls).toContainEqual(["is", "budgets.deactivated_at", null]);
  });

  it("filters by budget_id when given", async () => {
    await list("?budget_id=b-1");

    expect(calls).toContainEqual(["eq", "budget_id", "b-1"]);
  });

  it("falls back to sorting by id for unknown sort columns", async () => {
    const res = await list("?sort=nope");

    expect(res.status).toBe(200);
    expect(calls).toContainEqual(["order", "id", { ascending: true }]);
  });

  it("pages with range()", async () => {
    await list("?page=2&size=5");

    expect(calls).toContainEqual(["range", 10, 14]);
  });
});

describe("PUT /api/budget-items/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  async function put(body: unknown) {
    const { PUT } = await import("./route");
    return PUT(
      new NextRequest("http://localhost/api/budget-items/item-1", {
        method: "PUT",
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id: ["item-1"] }) },
    );
  }

  it("writes last_modified_by (a real column), never updated_by", async () => {
    const { update } = await import("@/lib/supabase/queries");
    vi.mocked(update).mockResolvedValue({ id: "item-1", amount: 50 } as never);

    const res = await put({ amount: 50 });

    expect(res.status).toBe(200);
    const written = vi.mocked(update).mock.calls[0][2] as Record<
      string,
      unknown
    >;
    expect(written).toEqual({ amount: 50, last_modified_by: "user-1" });
    expect(written).not.toHaveProperty("updated_by");
  });

  it("only lets the body set amount and category_id", async () => {
    const { update } = await import("@/lib/supabase/queries");
    vi.mocked(update).mockResolvedValue({ id: "item-1" } as never);

    await put({
      amount: 10,
      category_id: "c-2",
      budget_id: "someone-elses-budget",
      created_by: "attacker",
      id: "other-id",
    });

    expect(vi.mocked(update)).toHaveBeenCalledWith("budget_items", "item-1", {
      amount: 10,
      category_id: "c-2",
      last_modified_by: "user-1",
    });
  });
});
