import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ---- mocks ----------------------------------------------------------------

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn().mockResolvedValue({ userId: "user-1" }),
}));

const mockDeleteById = vi.fn();
vi.mock("@/lib/supabase/queries", () => ({
  update: vi.fn(),
  deleteById: mockDeleteById,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({}),
}));

function makeParams(id?: string) {
  return { params: Promise.resolve({ id: id ? [id] : undefined }) };
}

// ---- DELETE ----------------------------------------------------------------

describe("DELETE /api/budgets/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hard-deletes the budget row and returns 204", async () => {
    mockDeleteById.mockResolvedValue(undefined);

    const { DELETE } = await import("./route");
    const res = await DELETE(
      new NextRequest("http://localhost/api/budgets/b-1", { method: "DELETE" }),
      makeParams("b-1"),
    );

    expect(res.status).toBe(204);
    // The route deletes only the parent row; its budget_items go with it
    // through the FK's ON DELETE CASCADE (checked below).
    expect(mockDeleteById).toHaveBeenCalledTimes(1);
    expect(mockDeleteById).toHaveBeenCalledWith("budgets", "b-1");
  });

  it("returns 400 without an id", async () => {
    const { DELETE } = await import("./route");
    const res = await DELETE(
      new NextRequest("http://localhost/api/budgets", { method: "DELETE" }),
      makeParams(),
    );

    expect(res.status).toBe(400);
    expect(mockDeleteById).not.toHaveBeenCalled();
  });
});

// ---- POST / PUT: a budget needs at least one category ----------------------

const EMPTY_ITEMS_MESSAGE = "Adicione pelo menos uma categoria ao orçamento";

/** Supabase stand-in for the write routes: rpc + the follow-up selects. */
function writeClient(existingItems: { category_id: string; amount: number }[] = []) {
  const rpc = vi.fn().mockResolvedValue({ data: "b-1", error: null });
  const selects: string[] = [];
  const from = vi.fn((table: string) => {
    const builder: Record<string, unknown> = {};
    builder.select = (columns: string) => {
      selects.push(`${table}: ${columns.replace(/\s+/g, " ").trim()}`);
      return builder;
    };
    builder.eq = () => builder;
    builder.single = () =>
      Promise.resolve({ data: { id: "b-1", budget_items: [] }, error: null });
    builder.then = (resolve: (value: unknown) => unknown) =>
      resolve({ data: existingItems, error: null });
    return builder;
  });
  return { client: { rpc, from }, rpc, selects };
}

async function useWriteClient(
  existingItems?: { category_id: string; amount: number }[],
) {
  const { createClient } = await import("@/lib/supabase/server");
  const mock = writeClient(existingItems);
  vi.mocked(createClient).mockResolvedValueOnce(mock.client as never);
  return mock;
}

const budgetBody = {
  name: "Dezembro",
  start_date: "2026-12-01",
  end_date: "2026-12-31",
  is_active: true,
};

function jsonRequest(method: string, url: string, body: unknown) {
  return new NextRequest(url, { method, body: JSON.stringify(body) });
}

describe("POST /api/budgets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it.each([
    ["missing", budgetBody],
    ["empty", { ...budgetBody, budget_items: [] }],
    ["not a list", { ...budgetBody, budget_items: "nope" }],
  ])("rejects %s budget_items with 400", async (_, body) => {
    const { rpc } = await useWriteClient();
    const { POST } = await import("./route");

    const res = await POST(
      jsonRequest("POST", "http://localhost/api/budgets", body),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(EMPTY_ITEMS_MESSAGE);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("creates a budget with at least one item", async () => {
    const { rpc } = await useWriteClient();
    const { POST } = await import("./route");

    const res = await POST(
      jsonRequest("POST", "http://localhost/api/budgets", {
        ...budgetBody,
        budget_items: [{ amount: 100, category: { id: "c-1" } }],
      }),
    );

    expect(res.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith(
      "create_budget_with_items",
      expect.objectContaining({
        p_budget_items: [{ category_id: "c-1", amount: 100 }],
      }),
    );
  });
});

describe("PUT /api/budgets/:id", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("rejects an empty budget_items list with 400", async () => {
    const { rpc } = await useWriteClient();
    const { PUT } = await import("./route");

    const res = await PUT(
      jsonRequest("PUT", "http://localhost/api/budgets/b-1", {
        ...budgetBody,
        budget_items: [],
      }),
      makeParams("b-1"),
    );

    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(EMPTY_ITEMS_MESSAGE);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("updates the items when given", async () => {
    const { rpc } = await useWriteClient();
    const { PUT } = await import("./route");

    const res = await PUT(
      jsonRequest("PUT", "http://localhost/api/budgets/b-1", {
        ...budgetBody,
        budget_items: [{ amount: 50, category: { id: "c-2" } }],
      }),
      makeParams("b-1"),
    );

    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith(
      "update_budget_with_items",
      expect.objectContaining({
        p_budget_id: "b-1",
        p_budget_items: [{ category_id: "c-2", amount: 50 }],
      }),
    );
  });

  it("keeps the current items when budget_items is omitted", async () => {
    // update_budget_with_items replaces every item, so omitting the list
    // must not reach it as [] (that would leave the budget empty).
    const { rpc } = await useWriteClient([{ category_id: "c-9", amount: 70 }]);
    const { PUT } = await import("./route");

    const res = await PUT(
      jsonRequest("PUT", "http://localhost/api/budgets/b-1", {
        ...budgetBody,
        name: "Renomeado",
      }),
      makeParams("b-1"),
    );

    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith(
      "update_budget_with_items",
      expect.objectContaining({
        p_name: "Renomeado",
        p_budget_items: [{ category_id: "c-9", amount: 70 }],
      }),
    );
  });
});

// ---- schema: children of budgets must cascade -------------------------------

/**
 * Replays the migrations in order and returns, for every foreign key that
 * references budgets(id), the clause from the last migration that defines it.
 * Keyed by the child column definition / constraint text that precedes it.
 */
function budgetForeignKeys(): { source: string; clause: string }[] {
  const dir = join(process.cwd(), "supabase", "migrations");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const found: { source: string; clause: string }[] = [];
  // Matches both the inline form `budget_id UUID ... REFERENCES budgets(id)`
  // and `FOREIGN KEY (budget_id) REFERENCES thc.budgets(id) ...`, up to the
  // end of the column definition or statement.
  const re =
    /([a-z_]+)\s+UUID[^,;]*?REFERENCES\s+(?:thc\.)?budgets\s*\(\s*id\s*\)([^,;]*)|ADD\s+CONSTRAINT\s+([a-z_]+)\s+FOREIGN\s+KEY\s*\(\s*([a-z_]+)\s*\)\s*REFERENCES\s+(?:thc\.)?budgets\s*\(\s*id\s*\)([^,;]*)/gi;

  for (const file of files) {
    const sql = readFileSync(join(dir, file), "utf8").replace(/--.*$/gm, "");
    for (const m of sql.matchAll(re)) {
      found.push({
        source: `${file}: ${m[1] ?? m[4]}`,
        clause: (m[2] ?? m[5] ?? "").trim(),
      });
    }
  }
  return found;
}

describe("budgets child tables", () => {
  it("cascade deletes, so deleting a budget with items does not fail", () => {
    const fks = budgetForeignKeys();
    expect(fks.length).toBeGreaterThan(0);

    // Today budget_items.budget_id is the only FK to budgets. The latest
    // definition of each referencing column must cascade, or
    // DELETE /api/budgets/:id hits 23503 and returns 500.
    const latestByColumn = new Map<string, (typeof fks)[number]>();
    for (const fk of fks) latestByColumn.set(fk.source.split(": ")[1], fk);

    expect([...latestByColumn.keys()]).toEqual(["budget_id"]);
    for (const fk of latestByColumn.values()) {
      expect(fk.clause, fk.source).toMatch(/ON\s+DELETE\s+CASCADE/i);
    }
  });
});
