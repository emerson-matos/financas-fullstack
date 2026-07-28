import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMonthlySummary } from "./use-monthly-summary";
import { api } from "@/lib/api";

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

describe("useMonthlySummary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch the monthly summary with a default 6-month range", async () => {
    const mockData = [
      {
        month: "2024-01",
        categories: {},
        total_income: 100,
        total_expense: 50,
        net: 50,
      },
    ];
    vi.mocked(api.get).mockResolvedValueOnce({ data: mockData });

    const { result } = renderHook(() => useMonthlySummary(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(api.get).toHaveBeenCalledWith(
      "/reports/monthly-summary",
      expect.objectContaining({
        params: expect.objectContaining({
          start_date: expect.any(String),
          end_date: expect.any(String),
        }),
      }),
    );
    expect(result.current.data).toEqual(mockData);
  });

  it("should use an explicit start/end date range when provided", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: [] });

    const startDate = new Date("2024-01-01T00:00:00Z");
    const endDate = new Date("2024-03-31T00:00:00Z");

    const { result } = renderHook(
      () => useMonthlySummary({ startDate, endDate }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(api.get).toHaveBeenCalledWith("/reports/monthly-summary", {
      params: {
        start_date: "2024-01-01",
        end_date: "2024-03-31",
      },
    });
  });
});
