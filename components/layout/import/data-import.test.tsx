import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { importSummary, ReviewTable, toImportRow } from "./data-import";

describe("ReviewTable", () => {
  it("shows the imported posting day, not the previous day", () => {
    render(
      <ReviewTable
        transactions={[
          {
            accountId: "acc-1",
            description: "Compra",
            amount: -10,
            // What /api/transactions/import returns for DTPOSTED 20261201.
            transactedAt: "2026-12-01T00:00:00-03:00",
            currency: "BRL",
            kind: "DEBIT",
          },
        ]}
      />,
    );

    // new Date("2026-12-01") is UTC midnight, i.e. 30/11/2026 in São Paulo.
    expect(screen.getByText("01/12/2026")).toBeTruthy();
    expect(screen.queryByText("30/11/2026")).toBeNull();
  });

  it("labels the kind in Portuguese, not DEBIT/CREDIT", () => {
    const base = {
      accountId: "acc-1",
      amount: 10,
      transactedAt: "2026-12-01T00:00:00-03:00",
      currency: "BRL",
    };
    render(
      <ReviewTable
        transactions={[
          { ...base, description: "Compra", amount: -10, kind: "DEBIT" },
          { ...base, description: "Salário", kind: "CREDIT" },
        ]}
      />,
    );

    expect(screen.getByText("Débito")).toBeTruthy();
    expect(screen.getByText("Crédito")).toBeTruthy();
    expect(screen.queryByText("DEBIT")).toBeNull();
    expect(screen.queryByText("CREDIT")).toBeNull();
  });

  it("marks rows already imported as duplicates", () => {
    const row = {
      accountId: "acc-1",
      amount: -10,
      transactedAt: "2026-12-01T00:00:00-03:00",
      currency: "BRL",
      kind: "DEBIT" as const,
    };
    render(
      <ReviewTable
        transactions={[
          { ...row, description: "Nova" },
          { ...row, description: "Antiga", duplicate: true },
        ]}
      />,
    );

    expect(screen.getAllByText("Duplicada")).toHaveLength(1);
  });
});

describe("toImportRow", () => {
  it("carries the parsed FITID and duplicate flag into the bulk payload row", () => {
    const row = toImportRow(
      {
        description: "COMPRA MERCADO EXEMPLO",
        amount: -42.5,
        transacted_at: "2026-12-01T00:00:00-03:00",
        kind: "DEBIT",
        fitId: "20261201001",
        duplicate: true,
        originalData: "",
      },
      "acc-1",
      "cat-1",
    );

    expect(row).toMatchObject({
      accountId: "acc-1",
      categoryId: "cat-1",
      transactedAt: "2026-12-01T00:00:00-03:00",
      fitId: "20261201001",
      duplicate: true,
    });
  });
});

describe("importSummary", () => {
  it("reports how many duplicates were skipped", () => {
    expect(importSummary(3, 2)).toBe(
      "3 transações importadas, 2 duplicadas ignoradas",
    );
    expect(importSummary(1, 1)).toBe(
      "1 transação importada, 1 duplicada ignorada",
    );
    expect(importSummary(0, 2)).toBe(
      "Nenhuma transação nova: 2 duplicadas ignoradas",
    );
    expect(importSummary(2, 0)).toBe("2 transações importadas");
  });
});
