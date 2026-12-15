import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Transaction } from "@/lib/types";

import { TransactionDetails } from "./transaction-details";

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

const mockToast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mockToast }),
}));

const mockDelete = vi.fn();
const transaction = {
  id: "tx-1",
  name: "Mercado",
  description: "Compra no mercado",
  account_id: "acc-1",
  category_id: null,
  amount: -120.5,
  kind: "DEBIT",
  user_id: "u1",
  deactivated_at: null,
  // 17:16 in São Paulo (UTC-3).
  transacted_at: "2026-12-01T20:16:00.000Z",
  created_at: "2026-12-01T20:16:00.000Z",
  updated_at: "2026-12-01T20:16:00.000Z",
  account: { id: "acc-1", identification: "Nubank", currency: "BRL" },
} as unknown as Transaction;
const transactionQuery = { data: transaction, isLoading: false, error: null };
const deleteMutation = { mutate: mockDelete, isPending: false };

vi.mock("@/hooks/use-transactions", () => ({
  useTransaction: () => transactionQuery,
  useDeleteTransaction: () => deleteMutation,
}));

describe("TransactionDetails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the transaction date as a pt-BR date with time", () => {
    render(<TransactionDetails transactionId="tx-1" />);

    expect(
      screen.getByText("1 de dezembro de 2026, 17:16"),
    ).toBeInTheDocument();
  });

  it("asks for confirmation before deleting", async () => {
    render(<TransactionDetails transactionId="tx-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));

    expect(
      await screen.findByRole("alertdialog", { name: /excluir transação/i }),
    ).toBeInTheDocument();
    expect(mockDelete).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /cancelar/i }));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("deletes, toasts and returns to the list after confirming", async () => {
    mockDelete.mockImplementation((_id, options) => options.onSuccess());
    render(<TransactionDetails transactionId="tx-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find(
        (button) => button.textContent === "Excluir",
      )!,
    );

    expect(mockDelete).toHaveBeenCalledWith("tx-1", expect.anything());
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Transação excluída" }),
    );
    expect(router.replace).toHaveBeenCalledWith("/dashboard/transactions");
  });

  it("shows a Portuguese error toast and stays when deleting fails", async () => {
    mockDelete.mockImplementation((_id, options) =>
      options.onError(new Error("HTTP Error: 500")),
    );
    render(<TransactionDetails transactionId="tx-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      Array.from(dialog.querySelectorAll("button")).find(
        (button) => button.textContent === "Excluir",
      )!,
    );

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Erro ao excluir a transação",
        variant: "destructive",
      }),
    );
    expect(router.replace).not.toHaveBeenCalled();
  });
});
