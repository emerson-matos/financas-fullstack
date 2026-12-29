import { describe, it, expect, vi, beforeEach } from "vitest";
import { ApiError, ConflictException } from "./errors";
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

describe("createErrorResponse error bodies", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("includes the ApiError's errorKey", async () => {
    const res = createErrorResponse(
      new ConflictException("Nome em uso", "duplicate_account"),
    );

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "Nome em uso",
      errorKey: "duplicate_account",
      statusCode: 409,
    });
  });

  it("maps a Postgres unique violation to 409 without leaking details", async () => {
    const res = createErrorResponse({
      code: "23505",
      message: 'duplicate key value violates unique constraint "uk_secret"',
    });

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.errorKey).toBe("duplicate");
    expect(JSON.stringify(body)).not.toContain("uk_secret");
  });

  it("keeps other database errors as a generic 500", async () => {
    const res = createErrorResponse({ code: "23514", message: "check" });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: "Internal server error",
      statusCode: 500,
    });
  });
});
