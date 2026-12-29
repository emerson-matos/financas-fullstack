import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

// Polyfills Radix Select needs in jsdom
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = vi.fn(() => false);
Element.prototype.releasePointerCapture = vi.fn();

import { useAccounts } from "@/hooks/use-accounts";

import { AccountForm } from "./account-create";

// Mock hooks
vi.mock("@/hooks/use-mobile");
vi.mock("@/hooks/use-accounts");
vi.mock("@/hooks/use-toast");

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

async function pickKind(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole("combobox", { name: /tipo de conta/i }));
  await user.click(await screen.findByRole("option", { name: label }));
}

async function pickBank(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole("combobox", { name: /banco/i }));
  await user.click(await screen.findByRole("option", { name: label }));
}

describe("AccountForm", () => {
  afterEach(() => {
    vi.mocked(useAccounts).mockReset();
  });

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
        { addAnother: false },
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
        expect.anything(),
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

  it("asks for the type before the bank and the name", () => {
    renderComponent();
    const kind = screen.getByRole("combobox", { name: /tipo de conta/i });
    const bank = screen.getByRole("combobox", { name: /banco/i });
    const name = screen.getByLabelText(/identificação da conta/i);
    expect(kind.compareDocumentPosition(bank) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bank.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("suggests a name from the bank and the type", async () => {
    const user = userEvent.setup();
    renderComponent();

    await pickKind(user, "Cartão de Crédito");
    await pickBank(user, "Nubank");

    expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue("Nubank Cartão");
  });

  it("stops suggesting once the user types a name, and resumes when it is cleared", async () => {
    const user = userEvent.setup();
    renderComponent();
    const name = screen.getByLabelText(/identificação da conta/i);

    await user.type(name, "Meu cartão roxo");
    await pickKind(user, "Cartão de Crédito");
    await pickBank(user, "Nubank");
    expect(name).toHaveValue("Meu cartão roxo");

    await user.clear(name);
    await pickBank(user, "Itaú");
    expect(name).toHaveValue("Itaú Cartão");
  });

  it("hides the bank for cash and suggests Carteira", async () => {
    const user = userEvent.setup();
    renderComponent();

    await pickKind(user, "Dinheiro");

    expect(screen.queryByRole("combobox", { name: /banco/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue("Carteira");
  });

  it("never replaces the name in edit mode", async () => {
    const user = userEvent.setup();
    renderComponent({
      mode: "edit",
      defaultValues: { identification: "Conta antiga", kind: "CHECKING", currency: "BRL" },
    });
    const name = screen.getByLabelText(/identificação da conta/i);
    await waitFor(() => expect(name).toHaveValue("Conta antiga"));

    await pickBank(user, "Nubank");

    expect(name).toHaveValue("Conta antiga");
  });

  it("sends the chosen bank and tells which button was pressed", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderComponent({ onSubmit });

    await pickKind(user, "Conta Corrente");
    await pickBank(user, "Nubank");
    await user.click(screen.getByRole("button", { name: /criar e adicionar outra/i }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          identification: "Nubank Conta",
          institution_id: NUBANK_ID,
        }),
        { addAnother: true },
      ),
    );

    onSubmit.mockClear();
    await user.click(screen.getByRole("button", { name: /^criar conta$/i }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.anything(), { addAnother: false }),
    );
  });

  it("suggests a numbered name when the plain one is already used", async () => {
    const user = userEvent.setup();
    vi.mocked(useAccounts).mockReturnValue({
      data: [
        { id: "a1", identification: "Nubank Conta", kind: "CHECKING", institution_id: NUBANK_ID },
        // "Nubank Conta 2" exists only as another type or without the bank,
        // so it is still free for a Nubank checking account.
        { id: "a2", identification: "Nubank Conta 2", kind: "CREDIT_CARD", institution_id: NUBANK_ID },
        { id: "a3", identification: "Nubank Conta 2", kind: "CHECKING", institution_id: null },
      ],
    } as never);
    renderComponent();

    await pickKind(user, "Conta Corrente");
    await pickBank(user, "Nubank");

    expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue("Nubank Conta 2");
  });

  it("clears the name error when a new suggestion fills the field", async () => {
    const user = userEvent.setup();
    renderComponent();

    await user.click(screen.getByRole("button", { name: /^criar conta$/i }));
    expect(
      await screen.findByText(/identificação deve ter pelo menos 2 caracteres/i),
    ).toBeInTheDocument();

    await pickKind(user, "Conta Corrente");
    await pickBank(user, "Nubank");

    expect(screen.getByLabelText(/identificação da conta/i)).toHaveValue("Nubank Conta");
    expect(
      screen.queryByText(/identificação deve ter pelo menos 2 caracteres/i),
    ).not.toBeInTheDocument();
  });

  it("shows loading state", () => {
    renderComponent({ isLoading: true });
    expect(
      screen.getByRole("button", { name: /criando conta/i }),
    ).toBeDisabled();
  });
});
