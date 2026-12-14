import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewTable } from "./data-import";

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
});
