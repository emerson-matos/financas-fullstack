import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useTimeline } from "./use-timeline";
import { timelineService } from "@/lib/services/timeline";

vi.mock("@/lib/services/timeline", () => ({
  timelineService: {
    getTimeline: vi.fn(),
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

describe("useTimeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch the first page with default size", async () => {
    vi.mocked(timelineService.getTimeline).mockResolvedValueOnce({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 1, number: 0 },
    });

    const { result } = renderHook(() => useTimeline(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(timelineService.getTimeline).toHaveBeenCalledWith({
      page: 0,
      size: 20,
    });
    expect(result.current.hasNextPage).toBe(false);
  });

  it("should expose a next page when more pages are available", async () => {
    vi.mocked(timelineService.getTimeline).mockResolvedValueOnce({
      content: [],
      page: { size: 10, total_elements: 30, total_pages: 3, number: 0 },
    });

    const { result } = renderHook(() => useTimeline({ size: 10 }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.hasNextPage).toBe(true);
  });
});
