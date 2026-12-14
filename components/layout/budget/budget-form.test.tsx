import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("explains why the only category cannot be removed", async () => {
    const user = userEvent.setup();
    render(<BudgetForm open onOpenChange={vi.fn()} />);

    const [remove] = screen.getAllByRole("button", {
      name: "Remover categoria",
    });
    const hint = screen.getByText(/precisa ter pelo menos uma categoria/i);
    expect(remove).toBeDisabled();
    expect(remove).toHaveAttribute("aria-describedby", hint.id);

    // With a second row either one can be removed, and the hint goes away.
    await user.click(screen.getByRole("button", { name: /^(add|adicionar)/i }));

    const buttons = screen.getAllByRole("button", {
      name: "Remover categoria",
    });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button).toBeEnabled();
      expect(button).not.toHaveAttribute("aria-describedby");
    }
    expect(
      screen.queryByText(/precisa ter pelo menos uma categoria/i),
    ).not.toBeInTheDocument();

    await user.click(buttons[1]);
    expect(
      screen.getByRole("button", { name: "Remover categoria" }),
    ).toBeDisabled();
    expect(
      screen.getByText(/precisa ter pelo menos uma categoria/i),
    ).toBeInTheDocument();
  });
});
