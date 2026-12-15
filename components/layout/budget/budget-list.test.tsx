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
    expect(screen.getByText("01/12/2026 — 31/12/2026")).toBeInTheDocument();
  });

  it("shows budget item amounts in reais, not dollars", () => {
    mockUseBudgets.mockReturnValue({
      data: [
        {
          ...budget,
          budget_items: [
            {
              id: "item-1",
              amount: 1200,
              spent: -359.88,
              category: { id: "cat-1", name: "Mercado" },
            },
          ],
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<BudgetList />);

    // Testing Library's default normalizer collapses the no-break space.
    expect(screen.getByText("R$ 359,88 / R$ 1.200,00")).toBeInTheDocument();
    expect(screen.queryByText(/^\$/)).not.toBeInTheDocument();
  });

  it("shows nothing spent as R$ 0,00 and 0,0% (no negative zero, comma decimal)", () => {
    mockUseBudgets.mockReturnValue({
      data: [
        {
          ...budget,
          budget_items: [
            {
              id: "item-1",
              amount: 500,
              spent: 0,
              category: { id: "cat-1", name: "Lazer" },
            },
          ],
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<BudgetList />);

    expect(screen.getByText("R$ 0,00 / R$ 500,00")).toBeInTheDocument();
    expect(
      screen.getByText("0,0% utilizado do orçamento"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/-R\$/)).not.toBeInTheDocument();
  });

  it("formats the used percentage in pt-BR", () => {
    mockUseBudgets.mockReturnValue({
      data: [
        {
          ...budget,
          budget_items: [
            {
              id: "item-1",
              amount: 1200,
              spent: -359.88,
              category: { id: "cat-1", name: "Mercado" },
            },
          ],
        },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<BudgetList />);

    expect(
      screen.getByText("30,0% utilizado do orçamento"),
    ).toBeInTheDocument();
  });
});
