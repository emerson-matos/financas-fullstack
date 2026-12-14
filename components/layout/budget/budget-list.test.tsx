import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Budget } from "@/lib/types";

import { BudgetList } from "./budget-list";

const mockUseBudgets = vi.fn();

vi.mock("@/hooks/use-budgets", () => ({
  useBudgets: () => mockUseBudgets(),
}));

vi.mock("@/components/layout/budget/budget-delete", () => ({
  BudgetDelete: () => null,
}));

const budget: Budget = {
  id: "budget-1",
  name: "Dezembro",
  // Postgres DATE columns come back as date-only strings.
  start_date: "2026-12-01",
  end_date: "2026-12-31",
  is_active: true,
  budget_items: [],
};

describe("BudgetList", () => {
  beforeEach(() => {
    mockUseBudgets.mockReturnValue({
      data: [budget],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
  });

  it("shows DATE columns on their calendar day regardless of timezone", () => {
    render(<BudgetList />);

    // new Date("2026-12-01") is UTC midnight, i.e. 30/11 in UTC-3.
    const start = new Date(2026, 11, 1).toLocaleDateString();
    const end = new Date(2026, 11, 31).toLocaleDateString();

    expect(screen.getByText(`${start} — ${end}`)).toBeInTheDocument();
  });
});
