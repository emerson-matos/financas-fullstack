import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useTransactions,
  useTransaction,
  useCreateTransaction,
  useUpdateTransaction,
  useDeleteTransaction,
  useRecentTransactions,
  useAllTransactions,
  useBulkCreateTransactions,
  useParseFileImport,
  useTransactionsForChart,
} from "./use-transactions";
import { transactionService } from "@/lib/services/transactions";
import type { UpdateTransactionRequest } from "@/lib/types";

vi.mock("@/lib/services/transactions", () => ({
  transactionService: {
    getTransactions: vi.fn(),
    getTransaction: vi.fn(),
    createTransaction: vi.fn(),
    updateTransaction: vi.fn(),
    deleteTransaction: vi.fn(),
    importTransactions: vi.fn(),
    parseFileImport: vi.fn(),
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

describe("useTransactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch transactions", async () => {
    const mockData = {
      content: [{
        id: "tx-1",
        name: "Test",
        description: "Test transaction",
        amount: 100,
        transacted_at: "2024-01-01",
        account_id: "acc-1",
        kind: "DEBIT",
        category_id: "cat-1",
        user_id: "user-1",
        deactivated_at: null,
        created_at: "2024-01-01",
        updated_at: "2024-01-01",
      }],
      page: { size: 10, total_elements: 1, total_pages: 1, number: 0 },
    };
    vi.mocked(transactionService.getTransactions).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useTransactions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.getTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        sort: ["transacted_at,desc"],
      })
    );
    expect(result.current.data).toEqual(mockData.content);
  });

  it("should fetch transactions with custom params", async () => {
    const mockData = {
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    };
    vi.mocked(transactionService.getTransactions).mockResolvedValueOnce(mockData);

    const { result } = renderHook(
      () => useTransactions({ search: "groceries", size: 20 }),
      { wrapper: createWrapper() }
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.getTransactions).toHaveBeenCalledWith(
      expect.objectContaining({
        search: "groceries",
        size: 20,
        sort: ["transacted_at,desc"],
      })
    );
  });
});

describe("useTransaction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch single transaction", async () => {
    const mockData = {
      id: "tx-123",
      name: "Test Transaction",
      description: "Test desc",
      amount: 50,
      transacted_at: "2024-01-01",
      account_id: "acc-1",
      kind: "DEBIT",
      category_id: "cat-1",
      user_id: "user-1",
      deactivated_at: null,
      created_at: "2024-01-01",
      updated_at: "2024-01-01",
    };
    vi.mocked(transactionService.getTransaction).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useTransaction("tx-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.getTransaction).toHaveBeenCalledWith("tx-123");
    expect(result.current.data).toEqual(mockData);
  });

  it("should not fetch when id is empty", async () => {
    const { result } = renderHook(() => useTransaction(""), {
      wrapper: createWrapper(),
    });

    expect(result.current.isFetching).toBe(false);
    expect(transactionService.getTransaction).not.toHaveBeenCalled();
  });
});

describe("useCreateTransaction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should create transaction and invalidate queries", async () => {
    const mockData = {
      id: "tx-new",
      name: "New Transaction",
      description: "Test",
      amount: 100,
      transacted_at: "2024-01-01",
      account_id: "acc-1",
      kind: "DEBIT",
      category_id: "cat-1",
      user_id: "user-1",
      deactivated_at: null,
      created_at: "2024-01-01",
      updated_at: "2024-01-01",
    };
    vi.mocked(transactionService.createTransaction).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useCreateTransaction(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      name: "New Transaction",
      description: "Test",
      amount: 100,
      kind: "DEBIT",
      transactedAt: "2024-01-01",
      currency: "BRL",
      accountId: "acc-1",
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "New Transaction",
        amount: 100,
      })
    );
  });

  it("should handle error on create failure", async () => {
    const error = new Error("Failed to create");
    vi.mocked(transactionService.createTransaction).mockRejectedValueOnce(error);

    const { result } = renderHook(() => useCreateTransaction(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      name: "New Transaction",
      description: "Test",
      amount: 100,
      kind: "DEBIT",
      transactedAt: "2024-01-01",
      currency: "BRL",
      accountId: "acc-1",
    });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(transactionService.createTransaction).toHaveBeenCalled();
  });
});

const transaction = {
  id: "tx-1",
  name: "Test",
  description: "Test transaction",
  amount: 100,
  transacted_at: "2024-01-01",
  account_id: "acc-1",
  kind: "DEBIT",
  category_id: "cat-1",
  user_id: "user-1",
  deactivated_at: null,
  created_at: "2024-01-01",
  updated_at: "2024-01-01",
};

describe("useUpdateTransaction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should update a transaction and invalidate queries", async () => {
    vi.mocked(transactionService.updateTransaction).mockResolvedValueOnce(
      transaction,
    );

    const { result } = renderHook(() => useUpdateTransaction(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      id: "tx-1",
      data: { name: "Updated", categoryId: "cat-1" } as UpdateTransactionRequest,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      "tx-1",
      expect.objectContaining({ name: "Updated", categoryId: "cat-1" }),
    );
  });

  it("should strip the category when categoryId is missing", async () => {
    vi.mocked(transactionService.updateTransaction).mockResolvedValueOnce(
      transaction,
    );

    const { result } = renderHook(() => useUpdateTransaction(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      id: "tx-1",
      data: { name: "Updated", category: { id: "cat-1" } } as never,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.updateTransaction).toHaveBeenCalledWith(
      "tx-1",
      { name: "Updated" },
    );
  });
});

describe("useDeleteTransaction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete a transaction and invalidate queries", async () => {
    vi.mocked(transactionService.deleteTransaction).mockResolvedValueOnce(
      undefined,
    );

    const { result } = renderHook(() => useDeleteTransaction(), {
      wrapper: createWrapper(),
    });

    result.current.mutate("tx-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.deleteTransaction).toHaveBeenCalledWith(
      "tx-1",
    );
  });

  it("does not refetch the deleted transaction while its detail page is still mounted", async () => {
    vi.mocked(transactionService.getTransaction).mockResolvedValue({
      id: "tx-1",
    } as never);
    vi.mocked(transactionService.getTransactions).mockResolvedValue({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    } as never);
    vi.mocked(transactionService.deleteTransaction).mockResolvedValueOnce(
      undefined,
    );

    // The detail page renders the record and the delete button together,
    // and only navigates away after the mutation settles.
    const { result, rerender } = renderHook(
      () => ({
        detail: useTransaction("tx-1"),
        list: useTransactions(),
        remove: useDeleteTransaction(),
      }),
      { wrapper: createWrapper() },
    );
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    expect(transactionService.getTransaction).toHaveBeenCalledTimes(1);
    expect(transactionService.getTransactions).toHaveBeenCalledTimes(1);

    result.current.remove.mutate("tx-1");
    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
    rerender();

    // The list is refreshed, the deleted record is not (it would 404).
    await waitFor(() =>
      expect(transactionService.getTransactions).toHaveBeenCalledTimes(2),
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(transactionService.getTransaction).toHaveBeenCalledTimes(1);
  });

  it("drops the deleted transaction from the cache once nobody observes it", async () => {
    vi.mocked(transactionService.getTransaction).mockResolvedValue({
      id: "tx-1",
    } as never);
    vi.mocked(transactionService.deleteTransaction).mockResolvedValueOnce(
      undefined,
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const detail = renderHook(() => useTransaction("tx-1"), { wrapper });
    await waitFor(() => expect(detail.result.current.isSuccess).toBe(true));
    const { result } = renderHook(() => useDeleteTransaction(), { wrapper });

    result.current.mutate("tx-1");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(queryClient.getQueryData(["transactions", "tx-1"])).toBeDefined();

    // Navigating away unmounts the detail page.
    detail.unmount();
    expect(queryClient.getQueryData(["transactions", "tx-1"])).toBeUndefined();
  });
});

describe("useRecentTransactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch the most recent transactions with a default limit", async () => {
    vi.mocked(transactionService.getTransactions).mockResolvedValueOnce({
      content: [transaction],
      page: { size: 10, total_elements: 1, total_pages: 1, number: 0 },
    });

    const { result } = renderHook(() => useRecentTransactions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.getTransactions).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 10 }),
    );
  });
});

describe("useAllTransactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch a large page of transactions", async () => {
    vi.mocked(transactionService.getTransactions).mockResolvedValueOnce({
      content: [],
      page: { size: 1000, total_elements: 0, total_pages: 0, number: 0 },
    });

    const { result } = renderHook(() => useAllTransactions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.getTransactions).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 1000 }),
    );
  });
});

describe("useTransactionsForChart", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch a large page of transactions for charting", async () => {
    vi.mocked(transactionService.getTransactions).mockResolvedValueOnce({
      content: [],
      page: { size: 1000, total_elements: 0, total_pages: 0, number: 0 },
    });

    const { result } = renderHook(() => useTransactionsForChart(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.getTransactions).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 1000 }),
    );
  });
});

describe("useBulkCreateTransactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should import transactions and invalidate queries", async () => {
    vi.mocked(transactionService.importTransactions).mockResolvedValueOnce({
      transactions: [transaction],
      count: 1,
      skipped: 0,
    });

    const { result } = renderHook(() => useBulkCreateTransactions(), {
      wrapper: createWrapper(),
    });

    result.current.mutate([
      {
        name: "New Transaction",
        description: "Test",
        amount: 100,
        kind: "DEBIT",
        transactedAt: "2024-01-01",
        currency: "BRL",
        accountId: "acc-1",
      },
    ]);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.importTransactions).toHaveBeenCalled();
  });
});

describe("useParseFileImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should parse a file import request", async () => {
    const mockResult = {
      transactions: [],
      statistics: { total: 0, valid: 0, invalid: 0 },
      errors: [],
    };
    vi.mocked(transactionService.parseFileImport).mockResolvedValueOnce(
      mockResult as never,
    );

    const { result } = renderHook(() => useParseFileImport(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      accountId: "acc-1",
      fileContent: "content",
      fileName: "file.ofx",
    } as never);

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(transactionService.parseFileImport).toHaveBeenCalled();
  });
});
describe("transaction mutations refresh the Transações list", () => {
  // The Transações list and account pages read ["timeline"]; it went stale
  // because only ["transactions"] was invalidated.
  const setup = () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidate = vi.spyOn(queryClient, "invalidateQueries");
    const Wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return { invalidate, wrapper: Wrapper };
  };
  const refreshedTimeline = (invalidate: ReturnType<typeof setup>["invalidate"]) =>
    invalidate.mock.calls.some(([filters]) => filters?.queryKey?.[0] === "timeline");

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("on create", async () => {
    vi.mocked(transactionService.createTransaction).mockResolvedValueOnce(transaction);
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useCreateTransaction(), { wrapper });
    result.current.mutate({
      name: "N", description: "D", amount: 1, kind: "DEBIT",
      transactedAt: "2024-01-01", currency: "BRL", accountId: "acc-1",
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(refreshedTimeline(invalidate)).toBe(true);
  });

  it("on update", async () => {
    vi.mocked(transactionService.updateTransaction).mockResolvedValueOnce(transaction);
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useUpdateTransaction(), { wrapper });
    result.current.mutate({ id: "tx-1", data: { name: "U" } as UpdateTransactionRequest });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(refreshedTimeline(invalidate)).toBe(true);
  });

  it("on delete", async () => {
    vi.mocked(transactionService.deleteTransaction).mockResolvedValueOnce(undefined);
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useDeleteTransaction(), { wrapper });
    result.current.mutate("tx-1");
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(refreshedTimeline(invalidate)).toBe(true);
  });
});
