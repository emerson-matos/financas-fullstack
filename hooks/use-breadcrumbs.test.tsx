import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { useBreadcrumbs } from "./use-breadcrumbs";
import { useAccount } from "@/hooks/use-accounts";
import { useTransaction } from "@/hooks/use-transactions";
import { useRecurringTemplate } from "@/hooks/use-recurring";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
}));

vi.mock("@/hooks/use-accounts", () => ({
  useAccount: vi.fn(),
}));

vi.mock("@/hooks/use-transactions", () => ({
  useTransaction: vi.fn(),
}));

vi.mock("@/hooks/use-recurring", () => ({
  useRecurringTemplate: vi.fn(),
}));

describe("useBreadcrumbs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAccount).mockReturnValue({ data: undefined } as ReturnType<
      typeof useAccount
    >);
    vi.mocked(useTransaction).mockReturnValue({
      data: undefined,
    } as ReturnType<typeof useTransaction>);
    vi.mocked(useRecurringTemplate).mockReturnValue({
      data: undefined,
    } as ReturnType<typeof useRecurringTemplate>);
  });

  it("should use the exact route mapping when available", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard/accounts");

    const { result } = renderHook(() => useBreadcrumbs());

    expect(result.current).toEqual([
      { title: "Painel", link: "/dashboard/home" },
      { title: "Contas", link: "/dashboard/accounts" },
    ]);
  });

  it("should generate breadcrumbs from unmapped segments", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard/settings/profile");

    const { result } = renderHook(() => useBreadcrumbs());

    expect(result.current).toEqual([
      { title: "Painel", link: "/dashboard" },
      { title: "Configurações", link: "/dashboard/settings" },
      { title: "Perfil", link: "/dashboard/settings/profile" },
    ]);
  });

  it("should use the account identification for account detail pages", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard/accounts/acc-123");
    vi.mocked(useAccount).mockReturnValue({
      data: { identification: "My Checking Account" },
    } as unknown as ReturnType<typeof useAccount>);

    const { result } = renderHook(() => useBreadcrumbs());

    expect(useAccount).toHaveBeenCalledWith("acc-123");
    expect(result.current).toContainEqual({
      title: "My Checking Account",
      link: "/dashboard/accounts/acc-123",
    });
  });

  it("should not treat 'new' as an entity id", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard/accounts/new");

    renderHook(() => useBreadcrumbs());

    expect(useAccount).toHaveBeenCalledWith("");
  });

  it("should use the transaction description for transaction detail pages", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard/transactions/txn-1");
    vi.mocked(useTransaction).mockReturnValue({
      data: { description: "Grocery run" },
    } as unknown as ReturnType<typeof useTransaction>);

    const { result } = renderHook(() => useBreadcrumbs());

    expect(useTransaction).toHaveBeenCalledWith("txn-1");
    expect(result.current).toContainEqual({
      title: "Grocery run",
      link: "/dashboard/transactions/txn-1",
    });
  });

  it("should use the recurring template name for recurring detail pages", () => {
    vi.mocked(usePathname).mockReturnValue("/dashboard/recurring/rt-1/edit");
    vi.mocked(useRecurringTemplate).mockReturnValue({
      data: { name: "Rent" },
    } as unknown as ReturnType<typeof useRecurringTemplate>);

    const { result } = renderHook(() => useBreadcrumbs());

    expect(useRecurringTemplate).toHaveBeenCalledWith("rt-1");
    expect(result.current).toContainEqual({
      title: "Rent",
      link: "/dashboard/recurring/rt-1",
    });
    expect(result.current).toContainEqual({
      title: "Editar",
      link: "/dashboard/recurring/rt-1/edit",
    });
  });

  it.each([
    ["/dashboard/budgets", ["Painel", "Orçamentos"]],
    ["/dashboard/reports", ["Painel", "Relatórios"]],
    ["/dashboard/accounts/new", ["Painel", "Contas", "Nova conta"]],
    ["/dashboard/transactions/new", ["Painel", "Transações", "Nova transação"]],
    ["/dashboard/recurring/new", ["Painel", "Recorrências", "Nova recorrência"]],
  ])("shows Portuguese titles for %s", (pathname, titles) => {
    vi.mocked(usePathname).mockReturnValue(pathname);

    const { result } = renderHook(() => useBreadcrumbs());

    expect(result.current.map((item) => item.title)).toEqual(titles);
  });
});
