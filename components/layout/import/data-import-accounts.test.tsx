import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ImportResult, OfxDetection } from "@/lib/types";

import { DataImport, type FileImport, refsToRemember } from "./data-import";

// Polyfills Radix Select needs in jsdom
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = vi.fn(() => false);
Element.prototype.releasePointerCapture = vi.fn();

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/hooks/use-categories", () => ({
  useCategories: () => ({ data: [] }),
}));
vi.mock("@/hooks/use-accounts", () => ({
  useAccounts: () => ({
    data: [
      { id: "nu-1", identification: "Nubank Conta" },
      { id: "nu-2", identification: "Nubank Conta PJ" },
      { id: "nu-card", identification: "Nubank Cartão" },
      { id: "itau", identification: "Itaú" },
    ],
  }),
}));
vi.mock("@/hooks/use-institutions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-institutions")>()),
  useInstitutions: () => ({
    data: [
      { id: "i1", user_id: null, name: "Nubank", short_name: "Nubank", code: "260", color: null },
    ],
  }),
}));

const parse = vi.fn();
const bulk = vi.fn();
const remember = vi.fn();
vi.mock("@/hooks/use-transactions", () => ({
  useParseFileImport: () => ({ mutateAsync: parse }),
  useBulkCreateTransactions: () => ({ mutate: bulk, isPending: false }),
  useRememberOfxAccount: () => ({ mutateAsync: remember }),
}));

const REF = "f".repeat(64);

function result(
  match: OfxDetection["match"],
  duplicate?: boolean,
): ImportResult {
  return {
    transactions: [
      {
        description: "Compra",
        amount: -10,
        transacted_at: "2026-12-01T00:00:00-03:00",
        kind: "DEBIT",
        fitId: "fit-1",
        duplicate,
        originalData: "",
      },
    ],
    statistics: {
      totalRecords: 1,
      successfulRecords: 1,
      failedRecords: 0,
      duplicateRecords: 0,
    },
    errors: [],
    detection: {
      statement: "BANK",
      bank_code: "260",
      account_ref: REF,
      match,
    },
  };
}

async function upload(user: ReturnType<typeof userEvent.setup>) {
  const { container } = render(<DataImport />);
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(
    input,
    new File(["<OFX></OFX>"], "extrato.ofx", { type: "application/x-ofx" }),
  );
  return screen.findByRole("combobox", { name: "Conta para extrato.ofx" });
}

beforeEach(() => {
  parse.mockReset();
  bulk.mockReset();
  remember.mockReset().mockResolvedValue(undefined);
  bulk.mockImplementation((_rows, opts) =>
    opts.onSuccess({ count: 1, skipped: 0 }),
  );
});

describe("DataImport account per file", () => {
  it("shows only the matching accounts and waits for the user to pick", async () => {
    const user = userEvent.setup();
    parse.mockResolvedValueOnce(
      result({ reason: "several", account_id: null, candidate_ids: ["nu-1", "nu-2"] }),
    );
    const picker = await upload(user);

    // Uploaded without an account: the server picks it.
    expect(parse.mock.calls[0][0].accountId).toBeUndefined();
    expect(
      screen.getByText("Encontrei 2 contas desse banco. Escolha qual é."),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Escolha a conta de cada arquivo" }),
    ).toHaveProperty("disabled", true);

    await user.click(picker);
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Nubank Conta", "Nubank Conta PJ"]);

    parse.mockResolvedValueOnce(
      result({ reason: "chosen", account_id: "nu-2", candidate_ids: ["nu-2"] }, false),
    );
    await user.click(screen.getByRole("option", { name: "Nubank Conta PJ" }));

    // Re-read for that account, to flag duplicates there.
    await waitFor(() => expect(parse).toHaveBeenCalledTimes(2));
    expect(parse.mock.calls[1][0].accountId).toBe("nu-2");

    const importButton = await screen.findByRole("button", {
      name: "Importar 1 Transações",
    });
    await user.click(importButton);

    expect(bulk.mock.calls[0][0][0].accountId).toBe("nu-2");
    await waitFor(() =>
      expect(remember).toHaveBeenCalledWith({ accountId: "nu-2", accountRef: REF }),
    );
  });

  it("lets the user widen the list to every account", async () => {
    const user = userEvent.setup();
    parse.mockResolvedValueOnce(
      result({ reason: "several", account_id: null, candidate_ids: ["nu-1", "nu-2"] }),
    );
    const picker = await upload(user);

    await user.click(screen.getByRole("button", { name: "Ver todas as contas" }));
    await user.click(picker);
    expect(screen.getAllByRole("option")).toHaveLength(4);
  });

  it("preselects a single match and remembers it after the import", async () => {
    const user = userEvent.setup();
    parse.mockResolvedValueOnce(
      result({ reason: "single", account_id: "nu-1", candidate_ids: ["nu-1"] }, false),
    );
    const picker = await upload(user);

    expect(picker.textContent).toContain("Nubank Conta");
    await user.click(
      await screen.findByRole("button", { name: "Importar 1 Transações" }),
    );

    expect(parse).toHaveBeenCalledTimes(1);
    expect(bulk.mock.calls[0][0][0].accountId).toBe("nu-1");
    await waitFor(() =>
      expect(remember).toHaveBeenCalledWith({ accountId: "nu-1", accountRef: REF }),
    );
  });

  it("does not remember an account that was already remembered", async () => {
    const user = userEvent.setup();
    parse.mockResolvedValueOnce(
      result({ reason: "remembered", account_id: "nu-2", candidate_ids: ["nu-2"] }, true),
    );
    await upload(user);

    expect(
      screen.getByText("Mesma conta da última importação deste extrato."),
    ).toBeTruthy();
    // The only row is a duplicate there: nothing new to import.
    expect(
      screen.getByRole("button", { name: "Nenhuma transação nova" }),
    ).toHaveProperty("disabled", true);
    expect(within(document.body).getByText("Duplicada")).toBeTruthy();
    expect(remember).not.toHaveBeenCalled();
  });

  it("moves a remembered statement to the account the user picks instead", async () => {
    const user = userEvent.setup();
    parse.mockResolvedValueOnce(
      result({ reason: "remembered", account_id: "nu-2", candidate_ids: ["nu-2"] }, true),
    );
    const picker = await upload(user);

    await user.click(screen.getByRole("button", { name: "Ver todas as contas" }));
    await user.click(picker);
    parse.mockResolvedValueOnce(
      result({ reason: "chosen", account_id: "nu-1", candidate_ids: ["nu-1"] }, false),
    );
    await user.click(screen.getByRole("option", { name: "Nubank Conta" }));
    await user.click(
      await screen.findByRole("button", { name: "Importar 1 Transações" }),
    );

    expect(bulk.mock.calls[0][0][0].accountId).toBe("nu-1");
    await waitFor(() =>
      expect(remember).toHaveBeenCalledWith({ accountId: "nu-1", accountRef: REF }),
    );
  });

  it("offers every account when nothing matches", async () => {
    const user = userEvent.setup();
    parse.mockResolvedValueOnce(
      result({ reason: "none", account_id: null, candidate_ids: [] }),
    );
    const picker = await upload(user);

    expect(
      screen.getByText("Não reconheci a conta deste arquivo. Escolha uma."),
    ).toBeTruthy();
    await user.click(picker);
    expect(screen.getAllByRole("option")).toHaveLength(4);
  });
});

describe("refsToRemember", () => {
  const file = (
    key: string,
    accountId: string,
    match: OfxDetection["match"],
    ref: string | null = REF,
  ): FileImport => ({
    key,
    name: key,
    content: "",
    accountId,
    showAll: false,
    reparsing: false,
    checkedAccountId: null,
    result: { ...result(match), detection: { ...result(match).detection!, account_ref: ref } },
  });

  it("skips a statement whose files went to different accounts", () => {
    expect(
      refsToRemember([
        file("a", "nu-1", { reason: "chosen", account_id: "nu-1", candidate_ids: [] }),
        file("b", "nu-2", { reason: "chosen", account_id: "nu-2", candidate_ids: [] }),
      ]),
    ).toEqual([]);
  });

  it("remembers once per statement and skips files without an account number", () => {
    expect(
      refsToRemember([
        file("a", "nu-1", { reason: "chosen", account_id: "nu-1", candidate_ids: [] }),
        file("b", "nu-1", { reason: "single", account_id: "nu-1", candidate_ids: [] }),
        file("c", "itau", { reason: "chosen", account_id: "itau", candidate_ids: [] }, null),
      ]),
    ).toEqual([{ accountId: "nu-1", accountRef: REF }]);
  });

  it("remembers a new pick even when another account was remembered", () => {
    expect(
      refsToRemember([
        file("a", "nu-1", { reason: "remembered", account_id: "nu-2", candidate_ids: [] }),
      ]),
    ).toEqual([{ accountId: "nu-1", accountRef: REF }]);
  });
});
