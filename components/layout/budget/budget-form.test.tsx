import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { addMonths, format } from "date-fns";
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
const categoriesQuery: { data: unknown[] | undefined; isLoading: boolean } = {
  data: [],
  isLoading: false,
};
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
  it("opens in create mode while categories are still loading", async () => {
    // React Query returns `data: undefined` until the first fetch resolves.
    // Clicking "Criar Orçamento" that early used to loop the reset effect
    // (React error #185, maximum update depth exceeded).
    categoriesQuery.data = undefined;
    categoriesQuery.isLoading = true;
    try {
      render(<BudgetForm open onOpenChange={vi.fn()} />);
      expect(
        await screen.findByRole("button", {
          name: format(addMonths(new Date(), 1), "PPP", { locale: ptBR }),
        }),
      ).toBeInTheDocument();
    } finally {
      categoriesQuery.data = [];
      categoriesQuery.isLoading = false;
    }
  });

  it("shows a disabled category select while categories load", () => {
    categoriesQuery.data = undefined;
    categoriesQuery.isLoading = true;
    try {
      render(<BudgetForm open onOpenChange={vi.fn()} />);
      const select = screen.getByRole("combobox");
      expect(select).toBeDisabled();
      expect(select).toHaveAttribute("aria-busy", "true");
      expect(select).toHaveTextContent("Carregando categorias...");
    } finally {
      categoriesQuery.data = [];
      categoriesQuery.isLoading = false;
    }
  });

  it("shows an empty state when the user has no categories", () => {
    render(<BudgetForm open onOpenChange={vi.fn()} />);
    const select = screen.getByRole("combobox");
    expect(select).toBeDisabled();
    expect(select).not.toHaveAttribute("aria-busy");
    expect(select).toHaveTextContent("Nenhuma categoria cadastrada");
  });

  it("enables the category select once categories arrive", () => {
    categoriesQuery.data = [{ id: "cat-1", name: "Mercado" }];
    try {
      render(<BudgetForm open onOpenChange={vi.fn()} />);
      const select = screen.getByRole("combobox");
      expect(select).toBeEnabled();
      expect(select).toHaveTextContent("Selecione uma categoria");
    } finally {
      categoriesQuery.data = [];
    }
  });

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

  it("shows the list-level error when the budget has no categories", async () => {
    // An existing budget with no items (the API used to accept that) loads
    // an empty list; submitting must say why instead of doing nothing.
    const user = userEvent.setup();
    mutation.mutateAsync.mockClear();
    render(
      <BudgetForm open onOpenChange={vi.fn()} budgetId={budget.id} />,
    );
    await screen.findByDisplayValue("Dezembro");

    await user.click(screen.getByRole("button", { name: "Salvar orçamento" }));

    expect(
      await screen.findByText("Adicione pelo menos uma categoria"),
    ).toBeInTheDocument();
    expect(mutation.mutateAsync).not.toHaveBeenCalled();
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

  it("opens the end-date picker on the end month and closes it after picking", async () => {
    render(<BudgetForm open onOpenChange={vi.fn()} />);

    // Create mode: the end date defaults to one month after the start date.
    const endDate = addMonths(new Date(), 1);
    fireEvent.click(
      screen.getByRole("button", {
        name: format(endDate, "PPP", { locale: ptBR }),
      }),
    );

    const grid = await screen.findByRole("grid");
    expect(grid).toHaveAccessibleName(
      format(endDate, "LLLL yyyy", { locale: ptBR }),
    );

    // Pick the 15th of the shown month.
    const picked = new Date(endDate.getFullYear(), endDate.getMonth(), 15);
    fireEvent.click(
      within(grid).getByRole("button", {
        name: new RegExp(format(picked, "d 'de' MMMM 'de' yyyy", { locale: ptBR })),
      }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("grid")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", {
        name: format(picked, "PPP", { locale: ptBR }),
      }),
    ).toBeInTheDocument();
  });

  it("closes the end-date picker and keeps the date when the selected day is clicked again", async () => {
    render(<BudgetForm open onOpenChange={vi.fn()} />);

    const endDate = addMonths(new Date(), 1);
    const trigger = screen.getByRole("button", {
      name: format(endDate, "PPP", { locale: ptBR }),
    });
    fireEvent.click(trigger);

    const grid = await screen.findByRole("grid");
    fireEvent.click(
      within(grid).getByRole("button", {
        // (?<!\d) keeps "1 de ..." from also matching "11" and "21 de ...".
        name: new RegExp(
          `(?<!\\d)${format(endDate, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}`,
        ),
      }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("grid")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", {
        name: format(endDate, "PPP", { locale: ptBR }),
      }),
    ).toBeInTheDocument();
  });
});
