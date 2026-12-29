import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { institutionService } from "@/lib/services/institutions";

import { institutionLabel, useInstitutions } from "./use-institutions";

vi.mock("@/lib/services/institutions", () => ({
  institutionService: { getInstitutions: vi.fn() },
}));

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  Wrapper.displayName = "QueryClientWrapper";
  return Wrapper;
};

describe("useInstitutions", () => {
  it("unwraps the list and sorts it by display name", async () => {
    vi.mocked(institutionService.getInstitutions).mockResolvedValueOnce({
      content: [
        { id: "i1", user_id: null, name: "Nubank", short_name: "Nubank", code: "260", color: null },
        { id: "i2", user_id: null, name: "Itaú Unibanco", short_name: "Itaú", code: "341", color: null },
        { id: "i3", user_id: null, name: "Banco Inter", short_name: "Inter", code: "077", color: null },
      ],
      page: { size: 3, total_elements: 3, total_pages: 1, number: 0 },
    });

    const { result } = renderHook(() => useInstitutions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map(institutionLabel)).toEqual([
      "Inter",
      "Itaú",
      "Nubank",
    ]);
  });
});

describe("institutionLabel", () => {
  it("falls back to the name when there is no short name", () => {
    expect(institutionLabel({ name: "Banco X", short_name: null })).toBe("Banco X");
  });
});
