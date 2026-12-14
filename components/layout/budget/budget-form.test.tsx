import { render, screen } from "@testing-library/react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { describe, expect, it, vi } from "vitest";

import type { Budget } from "@/lib/types";

import { BudgetForm } from "./budget-form";

const budget: Budget = {
  id: "budget-1",
  name: "Dezembro",
  // Postgres DATE columns come back as date-only strings.
  start_date: "2026-12-01",
  end_date: "2026-12-31",
  is_active: true,
  budget_items: [],
};

// Hook results must be referentially stable across renders, like React Query's,
// or the form's reset effect re-runs on every render.
const budgetQuery = { data: budget, isLoading: false };
const categoriesQuery = { data: [] };
const mutation = { mutateAsync: vi.fn() };
const toastApi = { toast: vi.fn() };

vi.mock("@/hooks/use-budgets", () => ({
  useBudget: () => budgetQuery,
  useCreateBudget: () => mutation,
  useUpdateBudget: () => mutation,
}));

vi.mock("@/hooks/use-categories", () => ({
  useCategories: () => categoriesQuery,
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => toastApi,
}));

describe("BudgetForm", () => {
  it("pre-fills DATE columns on their calendar day regardless of timezone", async () => {
    render(
      <BudgetForm open onOpenChange={vi.fn()} budgetId={budget.id} />,
    );

    // new Date("2026-12-01") is UTC midnight, i.e. 30/11 in UTC-3.
    const start = format(new Date(2026, 11, 1), "PPP", { locale: ptBR });
    const end = format(new Date(2026, 11, 31), "PPP", { locale: ptBR });

    expect(await screen.findByText(start)).toBeInTheDocument();
    expect(screen.getByText(end)).toBeInTheDocument();
  });
});
