import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HttpError } from "@/lib/api";

import { AccountEditForm } from "./account-edit-form";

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
vi.mock("@/hooks/use-institutions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-institutions")>()),
  useInstitutions: () => ({
    data: [
      { id: "22222222-2222-4222-8222-222222222222", user_id: null, name: "Itaú Unibanco", short_name: "Itaú", code: "341", color: null },
      { id: NUBANK_ID, user_id: null, name: "Nubank", short_name: "Nubank", code: "260", color: null },
    ],
  }),
}));

const mockMutateAsync = vi.fn();
const account = {
  id: "acc-1",
  identification: "Nubank Conta",
  currency: "BRL",
  kind: "CHECKING",
  credit_limit: 0,
  bill_closing_day: 5,
  bill_due_day: 15,
  institution_id: NUBANK_ID,
};
vi.mock("@/hooks/use-accounts", () => ({
  useAccounts: () => ({ data: [] }),
  useAccount: () => ({ data: account, isLoading: false }),
  useUpdateAccount: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}));

describe("AccountEditForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("saves only the account's own fields, without initial_amount", async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockResolvedValue({ id: "acc-1" });
    render(<AccountEditForm accountId="acc-1" />);

    await user.click(screen.getByRole("button", { name: /salvar alterações/i }));

    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    const { data } = mockMutateAsync.mock.calls[0][0];
    expect(data).not.toHaveProperty("initial_amount");
    expect(data).toEqual(
      expect.objectContaining({
        identification: "Nubank Conta",
        kind: "CHECKING",
        credit_limit: undefined,
        // Saving without touching the bank keeps it.
        institution_id: NUBANK_ID,
      }),
    );
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith("/dashboard/accounts/acc-1"),
    );
  });

  it("keeps the typed name and shows the duplicate message under the field", async () => {
    const user = userEvent.setup();
    const message = 'Você já tem uma conta ou cartão chamado "Nubank".';
    mockMutateAsync.mockRejectedValue(
      new HttpError(409, message, "duplicate_account"),
    );
    render(<AccountEditForm accountId="acc-1" />);

    const input = screen.getByLabelText(/identificação da conta/i);
    await user.clear(input);
    await user.type(input, "Nubank");
    await user.click(screen.getByRole("button", { name: /salvar alterações/i }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveValue("Nubank");
    expect(mockToast).not.toHaveBeenCalled();
  });

  it("shows the Portuguese fallback, not the server's text, on a 500", async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockRejectedValue(
      new HttpError(500, "Internal server error"),
    );
    render(<AccountEditForm accountId="acc-1" />);

    await user.click(screen.getByRole("button", { name: /salvar alterações/i }));

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Erro ao atualizar a conta",
          description: "Não foi possível salvar as alterações.",
          variant: "destructive",
        }),
      ),
    );
    expect(router.push).not.toHaveBeenCalled();
  });

  it("drops the bank when the account becomes cash", async () => {
    const user = userEvent.setup();
    mockMutateAsync.mockResolvedValue({ id: "acc-1" });
    render(<AccountEditForm accountId="acc-1" />);

    await user.click(screen.getByRole("combobox", { name: /tipo de conta/i }));
    await user.click(await screen.findByRole("option", { name: "Dinheiro" }));
    await user.click(screen.getByRole("button", { name: /salvar alterações/i }));

    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalled());
    expect(mockMutateAsync.mock.calls[0][0].data).toEqual(
      expect.objectContaining({ kind: "CASH", institution_id: null }),
    );
  });
});
