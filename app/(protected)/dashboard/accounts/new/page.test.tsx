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

const mockMutateAsync = vi.fn();
const createMutation = { mutateAsync: mockMutateAsync, isPending: false };
vi.mock("@/hooks/use-accounts", () => ({
  useCreateAccount: () => createMutation,
}));

async function fillAndSubmit(kind = "Conta Corrente") {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/identificação da conta/i), "Nubank");
  await user.click(screen.getByRole("combobox", { name: /tipo de conta/i }));
  await user.click(await screen.findByRole("option", { name: kind }));
  await user.click(screen.getByRole("button", { name: /criar conta/i }));
}

describe("CreateAccountPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
});
