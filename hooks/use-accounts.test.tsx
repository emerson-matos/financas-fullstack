import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useAccounts,
  useAccount,
  useCreateAccount,
  useUpdateAccount,
  useDeleteAccount,
} from "./use-accounts";
import { accountService } from "@/lib/services/accounts";

vi.mock("@/lib/services/accounts", () => ({
  accountService: {
    getAccounts: vi.fn(),
    getAccount: vi.fn(),
    createAccount: vi.fn(),
    updateAccount: vi.fn(),
    deleteAccount: vi.fn(),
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

describe("useAccounts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch accounts", async () => {
    const mockData = {
      content: [{
        id: "acc-1",
        identification: "Bank Account",
        user_id: "user-1",
        kind: "CHECKING" as const,
        currency: "BRL",
        current_amount: 1000,
        created_at: "2024-01-01",
        updated_at: "2024-01-01",
        deactivated_at: null,
      }],
      page: { size: 10, total_elements: 1, total_pages: 1, number: 0 },
    };
    vi.mocked(accountService.getAccounts).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useAccounts(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(accountService.getAccounts).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 0,
        size: 100,
        sort: ["identification,asc"],
      })
    );
    expect(result.current.data).toEqual(mockData.content);
  });

  it("should fetch accounts with custom params", async () => {
    const mockData = {
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 2 },
    };
    vi.mocked(accountService.getAccounts).mockResolvedValueOnce(mockData);

    const { result } = renderHook(
      () => useAccounts({ page: 2, size: 20 }),
      { wrapper: createWrapper() }
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(accountService.getAccounts).toHaveBeenCalledWith(
      expect.objectContaining({
        page: 2,
        size: 20,
        sort: ["identification,asc"],
      })
    );
  });
});

describe("useAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch single account", async () => {
    const mockData = {
      id: "acc-123",
      identification: "Test Account",
      user_id: "user-1",
      kind: "CHECKING" as const,
      currency: "BRL",
      current_amount: 0,
      created_at: "2024-01-01",
      updated_at: "2024-01-01",
      deactivated_at: null,
    };
    vi.mocked(accountService.getAccount).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useAccount("acc-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(accountService.getAccount).toHaveBeenCalledWith("acc-123");
    expect(result.current.data).toEqual(mockData);
  });

  it("should not fetch when id is empty", async () => {
    const { result } = renderHook(() => useAccount(""), {
      wrapper: createWrapper(),
    });

    expect(result.current.isFetching).toBe(false);
    expect(accountService.getAccount).not.toHaveBeenCalled();
  });
});

describe("useCreateAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should create account and invalidate queries", async () => {
    const mockData = {
      id: "acc-new",
      identification: "New Account",
      user_id: "user-1",
      kind: "CHECKING" as const,
      currency: "BRL",
      current_amount: 0,
      created_at: "2024-01-01",
      updated_at: "2024-01-01",
      deactivated_at: null,
    };
    vi.mocked(accountService.createAccount).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useCreateAccount(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ identification: "New Account", kind: "CHECKING", currency: "BRL" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(accountService.createAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        identification: "New Account",
        kind: "CHECKING",
      })
    );
  });

  it("should handle error on create failure", async () => {
    const error = new Error("Failed to create");
    vi.mocked(accountService.createAccount).mockRejectedValueOnce(error);

    const { result } = renderHook(() => useCreateAccount(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ identification: "New Account", kind: "CHECKING", currency: "BRL" });

    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(accountService.createAccount).toHaveBeenCalled();
  });
});

describe("useUpdateAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should update account and invalidate queries", async () => {
    const mockData = {
      id: "acc-123",
      identification: "Updated Account",
      user_id: "user-1",
      kind: "CHECKING" as const,
      currency: "BRL",
      current_amount: 0,
      created_at: "2024-01-01",
      updated_at: "2024-01-01",
      deactivated_at: null,
    };
    vi.mocked(accountService.updateAccount).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useUpdateAccount(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({
      id: "acc-123",
      data: { identification: "Updated Account" },
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(accountService.updateAccount).toHaveBeenCalledWith("acc-123", {
      identification: "Updated Account",
    });
  });
});

describe("useDeleteAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete account and invalidate queries", async () => {
    vi.mocked(accountService.deleteAccount).mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useDeleteAccount(), {
      wrapper: createWrapper(),
    });

    result.current.mutate("acc-123");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(accountService.deleteAccount).toHaveBeenCalledWith("acc-123");
  });

  it("does not refetch the deleted account while its detail page is still mounted", async () => {
    vi.mocked(accountService.getAccount).mockResolvedValue({
      id: "acc-1",
    } as never);
    vi.mocked(accountService.getAccounts).mockResolvedValue({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    } as never);
    vi.mocked(accountService.deleteAccount).mockResolvedValueOnce(undefined);

    const { result, rerender } = renderHook(
      () => ({
        detail: useAccount("acc-1"),
        list: useAccounts(),
        remove: useDeleteAccount(),
      }),
      { wrapper: createWrapper() },
    );
    await waitFor(() => expect(result.current.detail.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    expect(accountService.getAccount).toHaveBeenCalledTimes(1);

    result.current.remove.mutate("acc-1");
    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true));
    rerender();

    await waitFor(() =>
      expect(accountService.getAccounts).toHaveBeenCalledTimes(2),
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(accountService.getAccount).toHaveBeenCalledTimes(1);
  });
});