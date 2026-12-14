import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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

    // Local calendar dates, as a date picker would produce them.
    const startDate = new Date(2024, 0, 1);
    const endDate = new Date(2024, 2, 31);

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

  describe("default range near the end of the day and month", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      // 22:30 local on the last day of the month: endOfMonth() is 23:59:59
      // local, which is already the next UTC day (and month) west of UTC.
      ["late evening on the last day of a month", new Date(2026, 10, 30, 22, 30), "2026-06-01", "2026-11-30"],
      ["just before midnight on New Year's Eve", new Date(2026, 11, 31, 23, 59), "2026-07-01", "2026-12-31"],
      // Local midnight on the 1st: still the previous UTC day east of UTC.
      ["midnight on the first of a month", new Date(2026, 11, 1, 0, 0), "2026-07-01", "2026-12-31"],
    ])("%s", async (_label, now, start, end) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(now);
      vi.mocked(api.get).mockResolvedValueOnce({ data: [] });

      const { result } = renderHook(() => useMonthlySummary(), {
        wrapper: createWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));

      expect(api.get).toHaveBeenCalledWith("/reports/monthly-summary", {
        params: { start_date: start, end_date: end },
      });
    });
  });
});
