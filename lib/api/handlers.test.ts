import { describe, it, expect, vi, beforeEach } from "vitest";
import { ApiError } from "./errors";
import {
  createErrorResponse,
  createPagedContent,
  createSuccessResponse,
  NO_STORE_CACHE_CONTROL,
} from "./handlers";

describe("API response cache headers", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("marks success responses as private and uncacheable", () => {
    const res = createSuccessResponse({ id: 1 });
    const cacheControl = res.headers.get("Cache-Control")!;

    expect(cacheControl).toBe(NO_STORE_CACHE_CONTROL);
    expect(cacheControl).toContain("private");
    expect(cacheControl).toContain("no-store");
    expect(cacheControl).not.toContain("public");
  });

  it("marks ApiError responses as private and uncacheable", () => {
    const res = createErrorResponse(new ApiError(404, "Not found"));

    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe(NO_STORE_CACHE_CONTROL);
  });

  it("marks unexpected error responses as private and uncacheable", () => {
    const res = createErrorResponse(new Error("boom"));

    expect(res.status).toBe(500);
    expect(res.headers.get("Cache-Control")).toBe(NO_STORE_CACHE_CONTROL);
  });
});

describe("createPagedContent", () => {
  it("builds the shared { content, page } list shape", () => {
    expect(createPagedContent([{ id: 1 }], 45, 2, 20)).toEqual({
      content: [{ id: 1 }],
      page: { size: 20, total_elements: 45, total_pages: 3, number: 2 },
    });
  });

  it("treats missing data and count as an empty page", () => {
    expect(createPagedContent(null, null, 0, 10)).toEqual({
      content: [],
      page: { size: 10, total_elements: 0, total_pages: 0, number: 0 },
    });
  });
});
