import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useChartData } from "./use-chart-data";
import { api } from "@/lib/api";
import type { Transaction } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  Wrapper.displayName = "QueryClientWrapper";
  return Wrapper;
};

const makeTransaction = (overrides: Partial<Transaction>): Transaction => ({
  id: "txn-1",
  name: "Transaction",
  description: "",
  amount: 100,
  transacted_at: "2024-06-15",
  account_id: "acc-1",
  kind: "DEBIT",
  category_id: "cat-1",
  user_id: "user-1",
  deactivated_at: null,
  created_at: "2024-06-15",
  updated_at: "2024-06-15",
  ...overrides,
});

describe("useChartData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.setSystemTime(new Date("2024-06-15T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should request transactions scoped to an account when provided", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { content: [], page: { size: 1000, total_elements: 0, total_pages: 0, number: 0 } },
    });

    const { result } = renderHook(() => useChartData("acc-1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(api.get).toHaveBeenCalledWith("/transactions", {
      params: {
        size: 1000,
        sort: "transacted_at,desc",
        account_id: "acc-1",
      },
    });
  });

  it("should aggregate debit and credit totals by month within the last 6 months", async () => {
    const transactions = [
      makeTransaction({ transacted_at: "2024-06-01", amount: 50, kind: "DEBIT" }),
      makeTransaction({ transacted_at: "2024-06-10", amount: 200, kind: "CREDIT" }),
      makeTransaction({ transacted_at: "2024-05-01", amount: 30, kind: "expense" }),
      makeTransaction({ transacted_at: "2024-05-05", amount: 70, kind: "income" }),
      // Outside the 6-month window, should be ignored
      makeTransaction({ transacted_at: "2023-01-01", amount: 999, kind: "DEBIT" }),
    ];
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        content: transactions,
        page: { size: 1000, total_elements: transactions.length, total_pages: 1, number: 0 },
      },
    });

    const { result } = renderHook(() => useChartData(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toHaveLength(6);

    const june = result.current.data?.find((d) => d.month === "Jun");
    expect(june).toMatchObject({ debit: 50, credit: 200 });

    const may = result.current.data?.find((d) => d.month === "May");
    expect(may).toMatchObject({ debit: 30, credit: 70 });

    const totalDebit = result.current.data?.reduce((sum, d) => sum + d.debit, 0);
    expect(totalDebit).toBe(80);
  });
});
