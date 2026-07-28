import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useCategories,
  useCategory,
  useCreateCategory,
  useUpdateCategory,
  useDeleteCategory,
} from "./use-categories";
import { categoryService } from "@/lib/services/categories";
import type { Category } from "@/lib/types";

vi.mock("@/lib/services/categories", () => ({
  categoryService: {
    getCategories: vi.fn(),
    getCategory: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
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

const category: Category = {
  id: "cat-1",
  name: "Groceries",
  user_id: "user-1",
  parent_id: null,
  deactivated_at: null,
  created_at: "2024-01-01",
  updated_at: "2024-01-01",
};

describe("useCategories", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch and unwrap categories with default sort", async () => {
    vi.mocked(categoryService.getCategories).mockResolvedValueOnce({
      content: [category],
      page: { size: 20, total_elements: 1, total_pages: 1, number: 0 },
    });

    const { result } = renderHook(() => useCategories(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(categoryService.getCategories).toHaveBeenCalledWith({
      sort: ["name,asc"],
    });
    expect(result.current.data).toEqual([category]);
  });

  it("should fetch with custom params", async () => {
    vi.mocked(categoryService.getCategories).mockResolvedValueOnce({
      content: [],
      page: { size: 20, total_elements: 0, total_pages: 0, number: 0 },
    });

    const { result } = renderHook(
      () => useCategories({ sort: ["name,desc"] }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(categoryService.getCategories).toHaveBeenCalledWith({
      sort: ["name,desc"],
    });
  });
});

describe("useCategory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should fetch a single category", async () => {
    vi.mocked(categoryService.getCategory).mockResolvedValueOnce(category);

    const { result } = renderHook(() => useCategory("cat-1"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(categoryService.getCategory).toHaveBeenCalledWith("cat-1");
    expect(result.current.data).toEqual(category);
  });

  it("should not fetch when id is empty", () => {
    const { result } = renderHook(() => useCategory(""), {
      wrapper: createWrapper(),
    });

    expect(result.current.isFetching).toBe(false);
    expect(categoryService.getCategory).not.toHaveBeenCalled();
  });
});

describe("useCreateCategory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should create a category", async () => {
    vi.mocked(categoryService.createCategory).mockResolvedValueOnce(category);

    const { result } = renderHook(() => useCreateCategory(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ name: "Groceries" });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(categoryService.createCategory).toHaveBeenCalledWith({
      name: "Groceries",
    });
  });
});

describe("useUpdateCategory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should update a category", async () => {
    vi.mocked(categoryService.updateCategory).mockResolvedValueOnce(category);

    const { result } = renderHook(() => useUpdateCategory(), {
      wrapper: createWrapper(),
    });

    result.current.mutate({ id: "cat-1", data: { name: "Updated" } });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(categoryService.updateCategory).toHaveBeenCalledWith("cat-1", {
      name: "Updated",
    });
  });
});

describe("useDeleteCategory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should delete a category", async () => {
    vi.mocked(categoryService.deleteCategory).mockResolvedValueOnce(
      undefined,
    );

    const { result } = renderHook(() => useDeleteCategory(), {
      wrapper: createWrapper(),
    });

    result.current.mutate("cat-1");

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(categoryService.deleteCategory).toHaveBeenCalledWith("cat-1");
  });
});
