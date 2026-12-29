import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HttpError } from "@/lib/api";

import { AccountDetails } from "./accounts-details";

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
const accountQuery = {
  data: {
    id: "acc-1",
    identification: "Nubank",
    currency: "BRL",
    current_amount: 1359.88,
    kind: "CHECKING",
  },
  isLoading: false,
};
const deleteMutation = { mutate: mockDelete, isPending: false };

vi.mock("@/hooks/use-accounts", () => ({
  useAccount: () => accountQuery,
  useDeleteAccount: () => deleteMutation,
}));

vi.mock("@/components/layout/transactions/transaction-list", () => ({
  TransactionList: () => null,
}));

vi.mock("@/components/layout/chart/app-chart", () => ({
  AppChart: () => null,
}));

function confirmDelete(dialog: HTMLElement) {
  fireEvent.click(
    Array.from(dialog.querySelectorAll("button")).find(
      (button) => button.textContent === "Excluir",
    )!,
  );
}

describe("AccountDetails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the balance in reais", () => {
    render(<AccountDetails id="acc-1" />);

    expect(screen.getByText("R$ 1.359,88")).toBeInTheDocument();
  });

  it("opens the new transaction form for this account, returning here", () => {
    render(<AccountDetails id="acc-1" />);

    fireEvent.click(screen.getByRole("button", { name: /nova transação/i }));

    const url = new URL(router.push.mock.lastCall![0], "http://localhost");
    expect(url.pathname).toBe("/dashboard/transactions/new");
    expect(url.searchParams.get("accountId")).toBe("acc-1");
    expect(url.searchParams.get("returnTo")).toBe("/dashboard/accounts/acc-1");
  });

  it("does not delete until the user confirms", async () => {
    render(<AccountDetails id="acc-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));

    const dialog = await screen.findByRole("alertdialog", {
      name: /excluir conta/i,
    });
    expect(dialog).toHaveTextContent("Nubank");
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it("toasts and returns to the list only after the delete succeeds", async () => {
    mockDelete.mockImplementation((_id, options) => options.onSuccess());
    render(<AccountDetails id="acc-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));
    confirmDelete(await screen.findByRole("alertdialog"));

    expect(mockDelete).toHaveBeenCalledWith("acc-1", expect.anything());
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Conta excluída" }),
    );
    expect(router.replace).toHaveBeenCalledWith("/dashboard/accounts");
  });

  it("shows an error toast and stays when the delete fails", async () => {
    mockDelete.mockImplementation((_id, options) =>
      options.onError(new Error("HTTP Error: 500")),
    );
    render(<AccountDetails id="acc-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));
    confirmDelete(await screen.findByRole("alertdialog"));

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Erro ao excluir a conta",
        variant: "destructive",
      }),
    );
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("explains why the delete was refused when the server says so", async () => {
    const message =
      "Esta conta tem transações ou lançamentos recorrentes, por isso não pode ser excluída.";
    mockDelete.mockImplementation((_id, options) =>
      options.onError(new HttpError(409, message, "account_has_transactions")),
    );
    render(<AccountDetails id="acc-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));
    confirmDelete(await screen.findByRole("alertdialog"));

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ description: message }),
    );
  });

  it("shows the Portuguese fallback, not the server's text, on a 500", async () => {
    mockDelete.mockImplementation((_id, options) =>
      options.onError(new HttpError(500, "Internal server error")),
    );
    render(<AccountDetails id="acc-1" />);

    fireEvent.click(screen.getByRole("button", { name: /excluir/i }));
    confirmDelete(await screen.findByRole("alertdialog"));

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        description:
          "Não foi possível excluir a conta. Tente novamente em alguns instantes.",
      }),
    );
  });
});
