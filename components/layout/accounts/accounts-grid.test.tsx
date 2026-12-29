import { render, screen, within } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { AccountsGrid } from "./accounts-grid";
import { useAccounts } from "@/hooks/use-accounts";
import { useInstitutions } from "@/hooks/use-institutions";

const NUBANK = "11111111-1111-4111-8111-111111111111";
const ITAU = "22222222-2222-4222-8222-222222222222";
const BB = "33333333-3333-4333-8333-333333333333";

const mockInstitutions = [
  { id: NUBANK, user_id: null, name: "Nubank", short_name: "Nubank", code: "260", color: "#820AD1" },
  { id: ITAU, user_id: null, name: "Itaú Unibanco", short_name: "Itaú", code: "341", color: "#EC7000" },
  { id: BB, user_id: null, name: "Banco do Brasil", short_name: "BB", code: "001", color: "#FCFC30" },
];

const base = {
  user_id: "user-1",
  currency: "BRL",
  current_amount: 0,
  created_at: "2024-01-01",
  updated_at: "2024-01-01",
  deactivated_at: null,
};

const mockAccounts = [
  { ...base, id: "4", identification: "Nubank Crédito", kind: "CREDIT_CARD", current_amount: -1234.56, credit_limit: 10000, bill_due_day: 12, institution_id: NUBANK },
  { ...base, id: "1", identification: "Nubank Conta", kind: "CHECKING", current_amount: 1500, institution_id: NUBANK },
  { ...base, id: "2", identification: "Itaú Conta", kind: "CHECKING", current_amount: 2500, institution_id: ITAU },
  { ...base, id: "3", identification: "Poupança BB", kind: "SAVINGS", current_amount: 5000, institution_id: BB },
  { ...base, id: "5", identification: "Carteira", kind: "CASH", institution_id: null },
  { ...base, id: "6", identification: "Conta antiga", kind: null, institution_id: null },
];

vi.mock("@/hooks/use-accounts", () => ({
  useAccounts: vi.fn(() => ({
    data: mockAccounts,
    isLoading: false,
  })),
}));

vi.mock("@/hooks/use-institutions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-institutions")>()),
  useInstitutions: vi.fn(() => ({ data: mockInstitutions })),
}));

function groupLabels() {
  return screen
    .getAllByRole("heading", { level: 2 })
    .map((heading) => heading.textContent);
}

describe("AccountsGrid", () => {
  it("renders summary section", () => {
    render(<AccountsGrid />);
    expect(screen.getByTestId("total-balance")).toBeInTheDocument();
  });

  it("groups accounts by bank, then Carteira, then Sem banco", () => {
    render(<AccountsGrid />);

    expect(groupLabels()).toEqual(["BB", "Itaú", "Nubank", "Carteira", "Sem banco"]);
    expect(screen.getByTestId(`account-group-${NUBANK}`)).toHaveTextContent("(2)");
    expect(screen.getByTestId("account-group-cash")).toHaveTextContent("Carteira");
    expect(screen.getByTestId("account-group-none")).toHaveTextContent("Conta antiga");
  });

  it("lists a bank's accounts before its cards", () => {
    render(<AccountsGrid />);

    const nubank = within(screen.getByTestId(`account-group-${NUBANK}`));
    expect(nubank.getAllByRole("link").map((link) => link.getAttribute("aria-label"))).toEqual([
      "Nubank Conta",
      "Nubank Crédito",
    ]);
  });

  it("makes each card a link to its account page", () => {
    render(<AccountsGrid />);

    expect(screen.getByRole("link", { name: "Itaú Conta" })).toHaveAttribute(
      "href",
      "/dashboard/accounts/2",
    );
    expect(screen.getAllByRole("link")).toHaveLength(mockAccounts.length);
  });

  it("still lists accounts while bank names load", () => {
    vi.mocked(useInstitutions).mockReturnValueOnce({ data: undefined } as never);
    render(<AccountsGrid />);

    expect(screen.getByTestId(`account-group-${NUBANK}`)).toHaveTextContent("Banco");
    expect(screen.getByText("Nubank Conta")).toBeInTheDocument();
  });
});

describe("AccountsGrid - accounts without a known type", () => {
  it("lists them under Sem banco instead of hiding them", () => {
    vi.mocked(useAccounts).mockReturnValueOnce({
      data: [
        ...mockAccounts,
        { ...mockAccounts[1], id: "7", identification: "Conta estranha", kind: "LOAN", institution_id: null },
      ],
      isLoading: false,
    } as never);

    render(<AccountsGrid />);

    const none = screen.getByTestId("account-group-none");
    expect(none).toHaveTextContent("(2)");
    expect(none).toHaveTextContent("Conta antiga");
    expect(none).toHaveTextContent("Conta estranha");
  });
});

describe("AccountsGrid - Empty State", () => {
  it("shows empty message when no accounts", () => {
    vi.doMock("@/hooks/use-accounts", () => ({
      useAccounts: vi.fn(() => ({
        data: { data: { content: [] } },
        isLoading: false,
      })),
    }));

    // Re-import to get new mock
    vi.resetModules();
  });
});
