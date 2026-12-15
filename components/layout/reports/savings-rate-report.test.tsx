import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SavingsRateReport } from "./savings-rate-report";

const mockUseTransactionsForChart = vi.fn();

vi.mock("@/hooks/use-transactions", () => ({
  useTransactionsForChart: () => mockUseTransactionsForChart(),
}));

describe("SavingsRateReport", () => {
  it("shows the savings rate with a pt-BR decimal comma", () => {
    mockUseTransactionsForChart.mockReturnValue({
      data: [
        { amount: 3000, account: { currency: "BRL" } },
        { amount: -1234.5, account: { currency: "BRL" } },
      ],
      isLoading: false,
      isFetching: false,
    });

    render(<SavingsRateReport />);

    // (3000 - 1234,5) / 3000 = 58,85%
    expect(screen.getByText("58,9%")).toBeInTheDocument();
    expect(screen.queryByText(/\d\.\d%/)).not.toBeInTheDocument();
  });
});
