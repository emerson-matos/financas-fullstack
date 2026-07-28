import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useReport } from "./use-report";
import { reportService } from "@/lib/services/reports";

vi.mock("@/lib/services/reports", () => ({
  reportService: {
    getReport: vi.fn(),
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

describe("useReport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch the report for a given type", async () => {
    const mockData = { years: [2024], data: [] };
    vi.mocked(reportService.getReport).mockResolvedValueOnce(mockData);

    const { result } = renderHook(() => useReport("net-worth"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(reportService.getReport).toHaveBeenCalledWith("net-worth");
    expect(result.current.data).toEqual(mockData);
  });

  it("should not fetch when type is empty", () => {
    const { result } = renderHook(() => useReport(""), {
      wrapper: createWrapper(),
    });

    expect(result.current.isFetching).toBe(false);
    expect(reportService.getReport).not.toHaveBeenCalled();
  });
});
