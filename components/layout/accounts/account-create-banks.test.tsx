import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AccountForm } from "./account-create";

// Polyfills Radix Select needs in jsdom
Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = vi.fn(() => false);
Element.prototype.releasePointerCapture = vi.fn();

vi.mock("@/hooks/use-mobile");
vi.mock("@/hooks/use-toast");
vi.mock("@/hooks/use-accounts", () => ({
  useAccounts: () => ({ data: [] }),
}));
// The bank list failed to load.
vi.mock("@/hooks/use-institutions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-institutions")>()),
  useInstitutions: () => ({
    data: undefined,
    isLoading: false,
    isError: true,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

describe("AccountForm when the bank list fails", () => {
  it("keeps an account's saved bank, named, instead of an empty box", () => {
    render(
      <AccountForm
        mode="edit"
        isLoading={false}
        onSubmit={vi.fn()}
        defaultValues={{
          identification: "Nubank Conta",
          kind: "CHECKING",
          currency: "BRL",
          institution_id: "11111111-1111-4111-8111-111111111111",
        }}
      />,
    );

    const picker = screen.getByRole("combobox", { name: /banco/i });
    expect(picker).toHaveTextContent("Banco salvo");
    expect(picker).toHaveProperty("disabled", true);
    expect(screen.getByText(/O banco atual fica como está/)).toBeTruthy();
  });
});
