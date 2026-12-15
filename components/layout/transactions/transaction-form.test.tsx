import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAccounts } from "@/hooks/use-accounts";
import { useCategories } from "@/hooks/use-categories";
import { useToast } from "@/hooks/use-toast";
import {
  useCreateTransaction,
  useTransaction,
  useUpdateTransaction,
} from "@/hooks/use-transactions";
import type { Account, Category, Transaction } from "@/lib/types";
import { TransactionForm } from "./transaction-form";

const router = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  forward: vi.fn(),
  prefetch: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

vi.mock("@/hooks/use-toast");
vi.mock("@/hooks/use-transactions");
vi.mock("@/hooks/use-accounts");
vi.mock("@/hooks/use-categories");

describe("TransactionForm", () => {
  const mockAccounts = [
    { id: "1", identification: "Account 1" },
    { id: "2", identification: "Account 2" },
  ];
  const mockCategories = [
    { id: "1", name: "Category 1" },
    { id: "2", name: "Category 2" },
  ];
  const mockTransaction: Transaction = {
    id: "1",
    name: "Test Transaction",
    account_id: "1",
    category_id: "1",
    amount: 100,
    description: "Test Transaction",
    transacted_at: new Date("2023-01-01"),
    kind: "DEBIT" as const,
    user_id: "1",
    deactivated_at: null,
    created_at: new Date("2023-01-01"),
    updated_at: new Date("2023-01-01"),
  };
  const mockMutate = vi.fn();
  const mockToast = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    (useToast as ReturnType<typeof vi.fn>).mockReturnValue({
      toast: mockToast,
    });
    (useAccounts as ReturnType<typeof vi.fn>).mockReturnValue({
      data: mockAccounts as Array<Account>,
      isLoading: false,
    });
    (useCategories as ReturnType<typeof vi.fn>).mockReturnValue({
      data: mockCategories as Array<Category>,
      isLoading: false,
    });
    (useTransaction as ReturnType<typeof vi.fn>).mockReturnValue({
      data: mockTransaction as Transaction,
      isLoading: false,
    });
    (useCreateTransaction as ReturnType<typeof vi.fn>).mockReturnValue({
      mutate: mockMutate,
      isPending: false,
    });
    (useUpdateTransaction as ReturnType<typeof vi.fn>).mockReturnValue({
      mutate: mockMutate,
      isPending: false,
    });
  });
  it("renders the form with initial values", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TransactionForm />
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText(/nome/i)).toBeTruthy();
    expect(screen.getByLabelText(/conta/i)).toBeTruthy();
    expect(screen.getByLabelText(/categoria/i)).toBeTruthy();
    expect(screen.getByLabelText(/valor/i)).toBeTruthy();
    expect(screen.getByLabelText(/descrição/i)).toBeTruthy();
    expect(screen.getByLabelText(/data/i)).toBeTruthy();
    expect(screen.getByText(/tipo de transação/i)).toBeTruthy();
  });

  const renderForm = (props: Parameters<typeof TransactionForm>[0] = {}) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TransactionForm {...props} />
      </QueryClientProvider>,
    );

  const submit = (name: RegExp) =>
    fireEvent.click(screen.getByRole("button", { name }));

  it("shows a success toast and leaves the form after creating", async () => {
    mockMutate.mockImplementation((_data, options) => options.onSuccess());
    renderForm({ accountId: "1" });

    submit(/criar transação/i);

    await waitFor(() => expect(mockMutate).toHaveBeenCalledTimes(1));
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Transação criada!" }),
    );
    expect(router.push).toHaveBeenCalledWith("/dashboard/accounts/1");
  });

  it("navigates to the transaction list after creating without an account", async () => {
    mockMutate.mockImplementation((_data, options) => options.onSuccess());
    renderForm();

    submit(/criar transação/i);

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/dashboard/transactions"),
    );
  });

  describe("when opened from an account", () => {
    beforeEach(() => {
      (useTransaction as ReturnType<typeof vi.fn>).mockReturnValue({
        data: undefined,
        isLoading: false,
      });
    });

    const accountCombobox = () =>
      screen.getByRole("combobox", { name: /conta/i });

    const fillRequiredFields = () => {
      fireEvent.change(screen.getByLabelText(/^valor/i), {
        target: { value: "12.34" },
      });
      fireEvent.change(screen.getByLabelText(/^descrição/i), {
        target: { value: "Café" },
      });
    };

    it("preselects that account", async () => {
      renderForm({ accountId: "2" });

      await waitFor(() =>
        expect(accountCombobox()).toHaveTextContent("Account 2"),
      );
    });

    it("ignores an account id that isn't one of the user's accounts", async () => {
      renderForm({ accountId: "not-mine" });

      await waitFor(() =>
        expect(accountCombobox()).toHaveTextContent("Selecione uma conta"),
      );
      expect(accountCombobox()).toBeEnabled();
    });

    it("returns to the returnTo page after creating", async () => {
      mockMutate.mockImplementation((_data, options) => options.onSuccess());
      renderForm({ accountId: "2", returnTo: "/dashboard/accounts/2?tab=x" });
      fillRequiredFields();

      submit(/criar transação/i);

      await waitFor(() =>
        expect(mockMutate).toHaveBeenCalledWith(
          expect.objectContaining({ accountId: "2" }),
          expect.anything(),
        ),
      );
      expect(router.push).toHaveBeenCalledWith("/dashboard/accounts/2?tab=x");
    });

    it.each([
      "https://evil.example/dashboard",
      "//evil.example/dashboard",
      "/login",
    ])("never follows the unsafe returnTo %s", async (returnTo) => {
      mockMutate.mockImplementation((_data, options) => options.onSuccess());
      renderForm({ accountId: "2", returnTo });
      fillRequiredFields();

      submit(/criar transação/i);

      await waitFor(() =>
        expect(router.push).toHaveBeenCalledWith("/dashboard/accounts/2"),
      );
    });
  });

  it("shows a Portuguese error toast when creating fails", async () => {
    mockMutate.mockImplementation((_data, options) =>
      options.onError(new Error("HTTP Error: 500")),
    );
    renderForm();

    submit(/criar transação/i);

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Erro ao criar a transação",
          variant: "destructive",
        }),
      ),
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows a Portuguese error toast when an edit fails", async () => {
    mockMutate.mockImplementation((_data, options) =>
      options.onError(new Error("HTTP Error: 500")),
    );
    renderForm({ transactionId: "1", redirect: true });

    submit(/salvar alterações/i);

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Erro ao atualizar a transação",
          variant: "destructive",
        }),
      ),
    );
    expect(router.back).not.toHaveBeenCalled();
  });

  it("shows a success toast and goes back after an edit", async () => {
    mockMutate.mockImplementation((_data, options) => options.onSuccess());
    renderForm({ transactionId: "1", redirect: true });

    submit(/salvar alterações/i);

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Transação atualizada!" }),
      ),
    );
    expect(router.back).toHaveBeenCalled();
  });

  it("does not fail silently when stored splits don't match the form schema", async () => {
    (useTransaction as ReturnType<typeof vi.fn>).mockReturnValue({
      data: {
        ...mockTransaction,
        splits: [
          { id: "s1", transaction_id: "1", category_id: "1", amount: 50 },
        ],
      },
      isLoading: false,
    });
    renderForm({ transactionId: "1", redirect: true });

    submit(/salvar alterações/i);

    await waitFor(() => expect(mockMutate).toHaveBeenCalledTimes(1));
  });

  it("shows a toast when the form is invalid", async () => {
    (useTransaction as ReturnType<typeof vi.fn>).mockReturnValue({
      data: undefined,
      isLoading: false,
    });
    renderForm();

    submit(/criar transação/i);

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Verifique os campos do formulário",
          variant: "destructive",
        }),
      ),
    );
    expect(mockMutate).not.toHaveBeenCalled();
  });
});
