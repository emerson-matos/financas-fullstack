import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Transactions } from "./transactions";

vi.mock("@/components/layout/transactions/transaction-list", () => ({
  TransactionList: () => <div data-testid="transaction-list" />,
}));

describe("Transactions page", () => {
  it("renders Criar Transação as a single link, not a link inside a button", () => {
    render(<Transactions />);

    const link = screen.getByRole("link", { name: "Criar Transação" });
    expect(link).toHaveAttribute("href", "/dashboard/transactions/new");
    expect(link.closest("button")).toBeNull();
    expect(link.querySelector("button")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Criar Transação" }),
    ).not.toBeInTheDocument();
  });
});
