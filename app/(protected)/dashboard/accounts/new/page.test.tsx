import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HttpError } from "@/lib/api";

import CreateAccountPage from "./page";

// Polyfills Radix Select needs in jsdom
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = vi.fn(() => false);
Element.prototype.releasePointerCapture = vi.fn();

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

const NUBANK_ID = "11111111-1111-4111-8111-111111111111";
const banks = vi.hoisted(() => {
  const list = [
    { id: "22222222-2222-4222-8222-222222222222", user_id: null, name: "Itaú Unibanco", short_name: "Itaú", code: "341", color: null },
    { id: "11111111-1111-4111-8111-111111111111", user_id: null, name: "Nubank", short_name: "Nubank", code: "260", color: null },
  ];
  return {
    list,
    refetch: vi.fn(),
    // Replaced per test for the loading and failure states.
    state: { data: list, isLoading: false, isError: false, isFetching: false } as {
      data?: typeof list;
      isLoading: boolean;
      isError: boolean;
      isFetching: boolean;
    },
  };
});
vi.mock("@/hooks/use-institutions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-institutions")>()),
  useInstitutions: () => ({ ...banks.state, refetch: banks.refetch }),
}));

const mockMutateAsync = vi.fn();
const createMutation = { mutateAsync: mockMutateAsync, isPending: false };
vi.mock("@/hooks/use-accounts", () => ({
  useCreateAccount: () => createMutation,
  useAccounts: () => ({ data: [] }),
}));

async function fillAndSubmit(
  kind = "Conta Corrente",
  { bank, button = /^criar conta$/i }: { bank?: string; button?: RegExp } = {},
) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/identificação da conta/i), "Nubank");
  await user.click(screen.getByRole("combobox", { name: /tipo de conta/i }));
  await user.click(await screen.findByRole("option", { name: kind }));
  if (bank) {
    await user.click(screen.getByRole("combobox", { name: /banco/i }));
    await user.click(await screen.findByRole("option", { name: bank }));
  }
  await user.click(screen.getByRole("button", { name: button }));
}

describe("CreateAccountPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockReset();
    banks.state = { data: banks.list, isLoading: false, isError: false, isFetching: false };
  });

  it("shows a success toast and opens the new account", async () => {
    mockMutateAsync.mockResolvedValue({ id: "acc-9" });
    render(<CreateAccountPage />);

    await fillAndSubmit();

    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/dashboard/accounts/acc-9"),
    );
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Conta criada com sucesso" }),
    );
  });

  it("shows an error toast and keeps the typed values when creating fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockMutateAsync.mockRejectedValue(new Error("HTTP Error: 500"));
    render(<CreateAccountPage />);

    await fillAndSubmit();

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Erro ao criar a conta",
          variant: "destructive",
        }),
      ),
    );
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue(
      "Nubank",
    );
  });

  it("does not send card fields for a non-card account", async () => {
    mockMutateAsync.mockResolvedValue({ id: "acc-9" });
    render(<CreateAccountPage />);

    await fillAndSubmit();

    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(mockMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "CHECKING",
        credit_limit: undefined,
        bill_closing_day: undefined,
        bill_due_day: undefined,
      }),
    );
  });

  it("shows a duplicate name under the field instead of a toast", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const message = 'Você já tem uma conta ou cartão chamado "Nubank".';
    mockMutateAsync.mockRejectedValue(
      new HttpError(409, message, "duplicate_account"),
    );
    render(<CreateAccountPage />);

    await fillAndSubmit();

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(mockToast).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it("shows the server's message in the toast when it sends one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockMutateAsync.mockRejectedValue(
      new HttpError(400, "O nome deve ter pelo menos 2 caracteres"),
    );
    render(<CreateAccountPage />);

    await fillAndSubmit();

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "O nome deve ter pelo menos 2 caracteres",
        }),
      ),
    );
  });

  it("shows the Portuguese fallback, not the server's text, on a 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockMutateAsync.mockRejectedValue(
      new HttpError(500, "Internal server error"),
    );
    render(<CreateAccountPage />);

    await fillAndSubmit();

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "Não foi possível criar a conta. Tente novamente.",
        }),
      ),
    );
  });

  it("sends the chosen bank", async () => {
    mockMutateAsync.mockResolvedValue({ id: "acc-9" });
    render(<CreateAccountPage />);

    await fillAndSubmit("Conta Corrente", { bank: "Nubank" });

    await waitFor(() =>
      expect(mockMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ institution_id: NUBANK_ID }),
      ),
    );
  });

  it("sends no bank for cash, even after a bank was picked", async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockResolvedValue({ id: "acc-9" });
    render(<CreateAccountPage />);

    // Pick a bank for a checking account first, then switch to cash: the
    // bank stays in the form state but must not be sent.
    await user.click(screen.getByRole("combobox", { name: /tipo de conta/i }));
    await user.click(await screen.findByRole("option", { name: "Conta Corrente" }));
    await user.click(screen.getByRole("combobox", { name: /banco/i }));
    await user.click(await screen.findByRole("option", { name: "Nubank" }));
    await user.clear(screen.getByLabelText(/identificação da conta/i));
    await fillAndSubmit("Dinheiro");

    await waitFor(() =>
      expect(mockMutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "CASH", institution_id: null }),
      ),
    );
  });

  it("stays on the page for the next account, keeping the bank", async () => {
    mockMutateAsync.mockResolvedValue({ id: "acc-9" });
    render(<CreateAccountPage />);

    await fillAndSubmit("Conta Corrente", {
      bank: "Nubank",
      button: /criar e adicionar outra/i,
    });

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Conta criada com sucesso" }),
      ),
    );
    expect(router.push).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue(""),
    );
    expect(screen.getByRole("combobox", { name: /banco/i })).toHaveTextContent("Nubank");
    expect(screen.getByRole("combobox", { name: /tipo de conta/i })).toHaveTextContent(
      "Selecione o tipo",
    );
  });

  it("keeps the last bank after adding a cash account", async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockResolvedValue({ id: "acc-9" });
    render(<CreateAccountPage />);

    // A Nubank account first, keeping the bank for the next one.
    await fillAndSubmit("Conta Corrente", {
      bank: "Nubank",
      button: /criar e adicionar outra/i,
    });
    await waitFor(() =>
      expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue(""),
    );

    // Then a cash account, also with "Criar e adicionar outra".
    await fillAndSubmit("Dinheiro", { button: /criar e adicionar outra/i });
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalledTimes(2));
    expect(mockMutateAsync).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: "CASH", institution_id: null }),
    );

    // The next account starts at Nubank again.
    await user.click(screen.getByRole("combobox", { name: /tipo de conta/i }));
    await user.click(await screen.findByRole("option", { name: "Conta Corrente" }));
    expect(screen.getByRole("combobox", { name: /banco/i })).toHaveTextContent(
      "Nubank",
    );
  });

  it("says the banks are loading", () => {
    banks.state = { data: undefined, isLoading: true, isError: false, isFetching: true };
    render(<CreateAccountPage />);

    expect(screen.getByText("Carregando bancos...")).toBeTruthy();
    expect(screen.getByRole("combobox", { name: /banco/i })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("says when the banks can't be loaded and lets the user retry", async () => {
    const user = userEvent.setup();
    banks.state = { data: undefined, isLoading: false, isError: true, isFetching: false };
    render(<CreateAccountPage />);

    expect(
      screen.getByText(/Não consegui carregar a lista de bancos/),
    ).toBeTruthy();
    // "Sem banco" still works, so an account can be created.
    expect(screen.getByRole("combobox", { name: /banco/i })).toHaveProperty(
      "disabled",
      false,
    );
    await user.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(banks.refetch).toHaveBeenCalled();
    // Retrying doesn't submit the form.
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it("shows the retry as loading while it runs", () => {
    banks.state = { data: undefined, isLoading: false, isError: true, isFetching: true };
    render(<CreateAccountPage />);

    expect(screen.getByText("Carregando bancos...")).toBeTruthy();
    expect(screen.queryByText(/Não consegui carregar/)).toBeNull();
  });
});
