import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabase } from "../../../../lib/ofx-import-dedup.fake";

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn(() => Promise.resolve({ userId: "user-1" })),
}));

let db = createFakeSupabase();
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => Promise.resolve(db)),
}));

import { POST } from "./route";

// What the import UI sends for a 2-transaction OFX file with FITIDs.
const ofxPayload = [
  {
    account: { id: "acc-1" },
    description: "Compra Mercado",
    amount: -42.5,
    kind: "DEBIT",
    transacted_at: "2026-12-01T00:00:00-03:00",
    currency: "BRL",
    fitId: "FIT-0001",
  },
  {
    account: { id: "acc-1" },
    description: "Pix recebido",
    amount: 100,
    kind: "CREDIT",
    transacted_at: "2026-12-02T00:00:00-03:00",
    currency: "BRL",
    fitId: "FIT-0002",
  },
];

async function bulk(transactions: unknown[]) {
  const request = new NextRequest("http://localhost/api/transactions/bulk", {
    method: "POST",
    body: JSON.stringify({ transactions }),
  });
  const response = await POST(request);
  return { status: response.status, body: await response.json() };
}

describe("POST /api/transactions/bulk", () => {
  beforeEach(() => {
    db = createFakeSupabase({
      user_accounts: [
        { id: "acc-1", user_id: "user-1" },
        { id: "acc-other", user_id: "user-2" },
      ],
      transactions: [],
    });
  });

  it("stores the OFX FITID in fit_id", async () => {
    const { status, body } = await bulk(ofxPayload);

    expect(status).toBe(201);
    expect(body.data.count).toBe(2);
    expect(body.data.skipped).toBe(0);
    expect(db.tables.transactions.map((t) => t.fit_id)).toEqual([
      "FIT-0001",
      "FIT-0002",
    ]);
  });

  it("accepts the legacy snake_case fit_id key", async () => {
    await bulk([{ ...ofxPayload[0], fitId: undefined, fit_id: "FIT-0001" }]);
    expect(db.tables.transactions[0].fit_id).toBe("FIT-0001");
  });

  it("skips FITIDs already imported for the account and reports them", async () => {
    await bulk(ofxPayload);
    const { status, body } = await bulk(ofxPayload);

    expect(status).toBe(200);
    expect(body.data.count).toBe(0);
    expect(body.data.skipped).toBe(2);
    expect(db.tables.transactions).toHaveLength(2);
  });

  it("imports only the new rows of a partially re-imported file", async () => {
    await bulk([ofxPayload[0]]);
    const { body } = await bulk(ofxPayload);

    expect(body.data.count).toBe(1);
    expect(body.data.skipped).toBe(1);
    expect(db.upserts.transactions.at(-1)?.map((t) => t.fit_id)).toEqual([
      "FIT-0002",
    ]);
  });

  it("counts rows the database ignored on conflict (e.g. soft-deleted, hidden by RLS)", async () => {
    // Pre-check can't see it, but the unique index (account_id, fit_id) still does.
    db = createFakeSupabase({
      user_accounts: [{ id: "acc-1", user_id: "user-1" }],
      transactions: [],
    });
    const select = db.from.bind(db);
    db.tables.transactions.push({
      account_id: "acc-1",
      fit_id: "FIT-0001",
      transacted_at: "2026-12-01T03:00:00+00:00",
      amount: -42.5,
      name: "Compra Mercado",
      deactivated_at: "2026-12-10T00:00:00Z",
    });
    // Hide that row from reads, as the RLS SELECT policy does.
    db.from = (table) => {
      const q = select(table);
      if (table === "transactions") q.is("deactivated_at", null);
      return q;
    };

    const { body } = await bulk(ofxPayload);
    expect(body.data.count).toBe(1);
    expect(body.data.skipped).toBe(1);
  });

  it("keeps the (account, date, amount, name) rule for rows without a FITID", async () => {
    const noFit = ofxPayload.map((t) => ({ ...t, fitId: undefined }));
    db.tables.transactions.push({
      account_id: "acc-1",
      fit_id: null,
      transacted_at: "2026-12-01T03:00:00+00:00",
      amount: -42.5,
      name: "Compra Mercado",
      deactivated_at: null,
    });

    const { body } = await bulk(noFit);

    expect(body.data.count).toBe(1);
    expect(body.data.skipped).toBe(1);
    expect(db.tables.transactions.at(-1)?.name).toBe("Pix recebido");
  });

  it("rejects accounts that don't belong to the user", async () => {
    const { status } = await bulk([
      { ...ofxPayload[0], account: { id: "acc-other" } },
    ]);

    expect(status).toBe(403);
    expect(db.tables.transactions).toHaveLength(0);
  });
});
