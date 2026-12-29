import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

// Polyfills Radix Select needs in jsdom
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = vi.fn(() => false);
Element.prototype.releasePointerCapture = vi.fn();

import { AccountForm } from "./account-create";

// Mock hooks
vi.mock("@/hooks/use-mobile");
vi.mock("@/hooks/use-accounts");
vi.mock("@/hooks/use-toast");

async function pickKind(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole("combobox", { name: /tipo de conta/i }));
  await user.click(await screen.findByRole("option", { name: label }));
}

describe("AccountForm", () => {
  const mockOnSubmit = vi.fn();
  const mockOnClose = vi.fn();

  const renderComponent = (props = {}) => {
    return render(
      <AccountForm
        onSubmit={mockOnSubmit}
        isLoading={false}
        onClose={mockOnClose}
        {...props}
      />,
    );
  };

  it("renders form fields", () => {
    renderComponent();
    expect(
      screen.getByLabelText(/identificação da conta/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/moeda/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/saldo inicial/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /criar conta/i }),
    ).toBeInTheDocument();
  });

  it("calls onSubmit with valid data", async () => {
    const user = userEvent.setup();
    renderComponent();

    const identificationInput = screen.getByLabelText(
      /identificação da conta/i,
    );
    const initialAmountInput = screen.getByLabelText(/saldo inicial/i);

    await user.type(identificationInput, "Nubank");
    await user.clear(initialAmountInput);
    await user.type(initialAmountInput, "1500.50");
    await pickKind(user, "Conta Corrente");

    const submitButton = screen.getByRole("button", { name: /criar conta/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          identification: "Nubank",
          initial_amount: 1500.5,
          currency: "BRL",
          kind: "CHECKING",
        }),
      );
    });
  });

  it("calls onClose when cancel button is clicked", async () => {
    const user = userEvent.setup();
    renderComponent();

    const cancelButton = screen.getByRole("button", { name: /cancelar/i });
    await user.click(cancelButton);

    expect(mockOnClose).toHaveBeenCalled();
  });

  it("validates required fields", async () => {
    const user = userEvent.setup();
    renderComponent();

    const submitButton = screen.getByRole("button", { name: /criar conta/i });
    await user.click(submitButton);

    await waitFor(() => {
      expect(
        screen.getByText(/identificação deve ter pelo menos 2 caracteres/i),
      ).toBeInTheDocument();
    });
  });

  it("requires a type before submitting", async () => {
    const user = userEvent.setup();
    mockOnSubmit.mockClear();
    renderComponent();

    await user.type(screen.getByLabelText(/identificação da conta/i), "Nubank");
    await user.click(screen.getByRole("button", { name: /criar conta/i }));

    expect(
      await screen.findByText(/selecione o tipo da conta/i),
    ).toBeInTheDocument();
    expect(mockOnSubmit).not.toHaveBeenCalled();
  });

  it("trims the name", async () => {
    const user = userEvent.setup();
    mockOnSubmit.mockClear();
    renderComponent({ defaultValues: { kind: "CHECKING" } });

    await user.type(
      screen.getByLabelText(/identificação da conta/i),
      "  Nubank Conta  ",
    );
    await user.click(screen.getByRole("button", { name: /criar conta/i }));

    await waitFor(() =>
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ identification: "Nubank Conta" }),
      ),
    );
  });

  it("shows a name error returned by the server under the field", async () => {
    const user = userEvent.setup();
    const message = 'Você já tem uma conta ou cartão chamado "Nubank".';
    renderComponent({
      defaultValues: { kind: "CHECKING" },
      onSubmit: vi.fn().mockResolvedValue({ identification: message }),
    });

    const input = screen.getByLabelText(/identificação da conta/i);
    await user.type(input, "Nubank");
    await user.click(screen.getByRole("button", { name: /criar conta/i }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveValue("Nubank");
  });

  it("leaves an emptied bill day empty instead of turning it into 1", async () => {
    const user = userEvent.setup();
    renderComponent({ defaultValues: { kind: "CREDIT_CARD" } });

    const closingDay = screen.getByLabelText(/fechamento/i);
    await user.clear(closingDay);

    expect(closingDay).toHaveValue(null);
  });

  it("shows loading state", () => {
    renderComponent({ isLoading: true });
    expect(
      screen.getByRole("button", { name: /criando conta/i }),
    ).toBeDisabled();
  });
});
