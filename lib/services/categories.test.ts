import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MockedObject } from "vitest";
import { categoryService } from "./categories";
import type { Category } from "@/lib/types";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import { api } from "@/lib/api";

const mockApi = api as MockedObject<typeof api>;

describe("categoryService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getCategories", () => {
    it("should fetch categories without sort", async () => {
      const mockData = { content: [], totalElements: 0, totalPages: 0 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await categoryService.getCategories({});

      expect(mockApi.get).toHaveBeenCalledWith("/categories", {
        params: { sort: undefined },
      });
      expect(result).toEqual(mockData);
    });

    it("should fetch categories with sort", async () => {
      const mockData = { content: [], totalElements: 0, totalPages: 0 };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await categoryService.getCategories({
        sort: ["name-asc"],
      });

      expect(mockApi.get).toHaveBeenCalledWith("/categories", {
        params: { sort: "name-asc" },
      });
      expect(result).toEqual(mockData);
    });
  });

  describe("getCategory", () => {
    it("should fetch a single category", async () => {
      const mockData: Category = {
        id: "cat-1",
        name: "Groceries",
        user_id: "user-1",
        parent_id: null,
        deactivated_at: null,
        created_at: "2024-01-01",
        updated_at: "2024-01-01",
      };
      mockApi.get.mockResolvedValueOnce({ data: mockData });

      const result = await categoryService.getCategory("cat-1");

      expect(mockApi.get).toHaveBeenCalledWith("/categories/cat-1");
      expect(result).toEqual(mockData);
    });
  });

  describe("createCategory", () => {
    it("should create a category", async () => {
      const input: Partial<Category> = { name: "New Category" };
      const mockResponse = { id: "cat-new", ...input };
      mockApi.post.mockResolvedValueOnce({ data: mockResponse });

      const result = await categoryService.createCategory(input);

      expect(mockApi.post).toHaveBeenCalledWith("/categories", input);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("updateCategory", () => {
    it("should update a category", async () => {
      const input: Partial<Category> = { name: "Updated" };
      const mockResponse = { id: "cat-1", ...input };
      mockApi.put.mockResolvedValueOnce({ data: mockResponse });

      const result = await categoryService.updateCategory("cat-1", input);

      expect(mockApi.put).toHaveBeenCalledWith("/categories/cat-1", input);
      expect(result).toEqual(mockResponse);
    });
  });

  describe("deleteCategory", () => {
    it("should delete a category", async () => {
      mockApi.delete.mockResolvedValueOnce({ data: null });

      await categoryService.deleteCategory("cat-1");

      expect(mockApi.delete).toHaveBeenCalledWith("/categories/cat-1");
    });
  });
});
