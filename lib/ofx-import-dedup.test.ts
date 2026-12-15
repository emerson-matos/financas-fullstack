import { describe, expect, it } from "vitest";
import { createFakeSupabase } from "./ofx-import-dedup.fake";
import {
  assertAccountsOwned,
  findDuplicates,
  normalizeFitId,
} from "./ofx-import-dedup";

type Client = Parameters<typeof findDuplicates>[0];
const asClient = (db: ReturnType<typeof createFakeSupabase>) =>
  db as unknown as Client;

describe("findDuplicates", () => {
  it("flags rows whose FITID already exists for that account", async () => {
    const db = createFakeSupabase({
      transactions: [
        {
          account_id: "acc-1",
          fit_id: "FIT-A",
          transacted_at: "2026-12-01T03:00:00+00:00",
          amount: -10,
          name: "Compra A",
        },
      ],
    });

    const flags = await findDuplicates(asClient(db), [
      {
        account_id: "acc-1",
        fit_id: "FIT-A",
        transacted_at: "2026-12-01T00:00:00-03:00",
        amount: -10,
        name: "Compra A",
      },
      {
        account_id: "acc-1",
        fit_id: "FIT-B",
        transacted_at: "2026-12-02T00:00:00-03:00",
        amount: -20,
        name: "Compra B",
      },
      // Same FITID on another account is not a duplicate.
      {
        account_id: "acc-2",
        fit_id: "FIT-A",
        transacted_at: "2026-12-01T00:00:00-03:00",
        amount: -10,
        name: "Compra A",
      },
    ]);

    expect(flags).toEqual([true, false, false]);
  });

  it("flags a FITID repeated within the same batch", async () => {
    const row = {
      account_id: "acc-1",
      fit_id: "FIT-A",
      transacted_at: "2026-12-01T00:00:00-03:00",
      amount: -10,
      name: "Compra",
    };
    const flags = await findDuplicates(asClient(createFakeSupabase()), [
      row,
      { ...row },
    ]);
    expect(flags).toEqual([false, true]);
  });

  it("falls back to (account, date, amount, name) for rows without a FITID", async () => {
    const db = createFakeSupabase({
      transactions: [
        {
          account_id: "acc-1",
          fit_id: null,
          // Stored as UTC; the import sends the São Paulo offset.
          transacted_at: "2026-12-01T03:00:00+00:00",
          amount: "-10.00",
          name: "Padaria",
          deactivated_at: null,
        },
      ],
    });

    const base = {
      account_id: "acc-1",
      transacted_at: "2026-12-01T00:00:00-03:00",
      amount: -10,
      name: "Padaria",
    };
    const flags = await findDuplicates(asClient(db), [
      base,
      { ...base, amount: -11 },
      { ...base, name: "Mercado" },
      { ...base, transacted_at: "2026-12-02T00:00:00-03:00" },
    ]);

    expect(flags).toEqual([true, false, false, false]);
  });

  it("does not collapse identical FITID-less rows within one batch", async () => {
    const row = {
      account_id: "acc-1",
      transacted_at: "2026-12-01T00:00:00-03:00",
      amount: -5,
      name: "Café",
    };
    const flags = await findDuplicates(asClient(createFakeSupabase()), [
      row,
      { ...row },
    ]);
    expect(flags).toEqual([false, false]);
  });

  it("does not apply the legacy rule to rows that have a FITID", async () => {
    const db = createFakeSupabase({
      transactions: [
        {
          account_id: "acc-1",
          fit_id: "FIT-OLD",
          transacted_at: "2026-12-01T03:00:00+00:00",
          amount: -5,
          name: "Café",
          deactivated_at: null,
        },
      ],
    });
    const flags = await findDuplicates(asClient(db), [
      {
        account_id: "acc-1",
        fit_id: "FIT-NEW",
        transacted_at: "2026-12-01T00:00:00-03:00",
        amount: -5,
        name: "Café",
      },
    ]);
    expect(flags).toEqual([false]);
  });
});

describe("assertAccountsOwned", () => {
  const db = createFakeSupabase({
    user_accounts: [
      { id: "acc-1", user_id: "user-1" },
      { id: "acc-2", user_id: "user-2" },
    ],
  });

  it("accepts the user's own accounts", async () => {
    await expect(
      assertAccountsOwned(asClient(db), ["acc-1", "acc-1"], "user-1"),
    ).resolves.toBeUndefined();
  });

  it("rejects another user's account", async () => {
    await expect(
      assertAccountsOwned(asClient(db), ["acc-1", "acc-2"], "user-1"),
    ).rejects.toMatchObject({ name: "ForbiddenException" });
  });
});

describe("normalizeFitId", () => {
  it("trims and drops empty values", () => {
    expect(normalizeFitId(" 123 ")).toBe("123");
    expect(normalizeFitId(456)).toBe("456");
    expect(normalizeFitId("")).toBeUndefined();
    expect(normalizeFitId(undefined)).toBeUndefined();
  });
});
