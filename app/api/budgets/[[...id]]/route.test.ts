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
