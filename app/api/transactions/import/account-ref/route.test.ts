import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabase } from "../../../../../lib/ofx-import-dedup.fake";
import { POST } from "./route";

vi.mock("@/lib/api/auth", () => ({
  requireAuth: vi.fn(() => Promise.resolve({ userId: "user-123" })),
}));

let db = createFakeSupabase();
vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(() => Promise.resolve(db)),
}));

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const REF = "a".repeat(64);

beforeEach(() => {
  db = createFakeSupabase({
    user_accounts: [
      { id: A, user_id: "user-123", ofx_account_ref: REF },
      { id: B, user_id: "user-123", ofx_account_ref: null },
      { id: OTHER, user_id: "someone-else", ofx_account_ref: REF },
    ],
  });
});

async function remember(body: unknown) {
  const response = await POST(
    new NextRequest("http://localhost/api/transactions/import/account-ref", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
  return response.status;
}

const refOf = (id: string) =>
  db.tables.user_accounts.find((a) => a.id === id)?.ofx_account_ref;

describe("POST /api/transactions/import/account-ref", () => {
  it("moves the statement to the chosen account", async () => {
    expect(await remember({ account_id: B, account_ref: REF })).toBe(200);

    expect(refOf(B)).toBe(REF);
    expect(refOf(A)).toBeNull();
    // Another user's account is never touched.
    expect(refOf(OTHER)).toBe(REF);
  });

  it("refuses an account that isn't the user's", async () => {
    expect(await remember({ account_id: OTHER, account_ref: "b".repeat(64) })).toBe(
      403,
    );
    expect(refOf(OTHER)).toBe(REF);
  });

  it("won't link an archived account", async () => {
    db.tables.user_accounts[1].deactivated_at = "2026-12-01T00:00:00Z";
    expect(await remember({ account_id: B, account_ref: REF })).toBe(409);
    expect(refOf(A)).toBe(REF);
  });

  it("refuses anything that isn't an account id and a hash", async () => {
    expect(await remember({ account_id: B, account_ref: "00000-7" })).toBe(400);
    expect(await remember({ account_id: "acc", account_ref: REF })).toBe(400);
    expect(await remember(null)).toBe(400);
    expect(refOf(B)).toBeNull();
  });
});
