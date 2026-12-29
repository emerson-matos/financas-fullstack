import { NextRequest, NextResponse } from "next/server";
import {
  ApiError,
  getPostgresErrorCode,
  PG_UNIQUE_VIOLATION,
} from "@/lib/api/errors";
import type { PageResponse as SharedPageResponse } from "@/lib/types";

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  errorKey?: string;
  statusCode: number;
}

// API responses carry per-user data, so no browser or shared cache (CDN) may
// store them. Same directives @supabase/ssr sends when it writes auth cookies,
// so setting this never weakens the library's headers.
export const NO_STORE_CACHE_CONTROL =
  "private, no-cache, no-store, max-age=0, must-revalidate";

function withNoStore<T extends NextResponse>(response: T): T {
  response.headers.set("Cache-Control", NO_STORE_CACHE_CONTROL);
  return response;
}

export interface PageResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export function createErrorResponse(
  error: unknown,
  statusCode: number = 500,
): NextResponse<ApiResponse<null>> {
  // Log the full error for debugging
  console.error("[API Error]", error);

  if (error instanceof ApiError) {
    return withNoStore(
      NextResponse.json(
        {
          error: error.message,
          ...(error.errorKey ? { errorKey: error.errorKey } : {}),
          statusCode: error.statusCode,
        },
        { status: error.statusCode },
      ),
    );
  }

  // A unique violation is the client's input clashing with an existing row,
  // not a server fault. Routes can throw a ConflictException with a more
  // specific message; this is the fallback.
  if (getPostgresErrorCode(error) === PG_UNIQUE_VIOLATION) {
    return withNoStore(
      NextResponse.json(
        {
          error: "Já existe um registro com esses dados.",
          errorKey: "duplicate",
          statusCode: 409,
        },
        { status: 409 },
      ),
    );
  }

  // Log stack trace server-side only, never expose to client
  if (error instanceof Error && error.stack) {
    console.error("[API Error Stack]", error.stack);
  }

  return withNoStore(
    NextResponse.json(
      {
        error: "Internal server error",
        statusCode,
      },
      { status: statusCode },
    ),
  );
}

export function createSuccessResponse<T>(
  data: T,
  statusCode: number = 200,
): NextResponse<ApiResponse<T>> {
  return withNoStore(
    NextResponse.json(
      {
        data,
        statusCode,
      },
      { status: statusCode },
    ),
  );
}

export function createPageResponse<T>(
  content: T[],
  totalElements: number,
  pageNumber: number = 0,
  pageSize: number = 20,
): PageResponse<T> {
  const totalPages = Math.ceil(totalElements / pageSize);
  return {
    content,
    totalElements,
    totalPages,
    currentPage: pageNumber,
    pageSize,
    hasNext: pageNumber < totalPages - 1,
    hasPrevious: pageNumber > 0,
  };
}

/**
 * Builds the `{ content, page }` list shape the frontend reads
 * (`PageResponse` in lib/types.ts), as /api/budgets and /api/transactions
 * return it.
 */
export function createPagedContent<T>(
  content: T[] | null | undefined,
  totalElements: number | null | undefined,
  pageNumber: number,
  pageSize: number,
): SharedPageResponse<T> {
  const total = totalElements ?? 0;
  return {
    content: content ?? [],
    page: {
      size: pageSize,
      total_elements: total,
      total_pages: Math.ceil(total / pageSize),
      number: pageNumber,
    },
  };
}

export async function apiHandler<T>(
  callback: (req: NextRequest) => Promise<NextResponse<T>>,
): Promise<(req: NextRequest) => Promise<NextResponse<T>>> {
  return callback;
}
