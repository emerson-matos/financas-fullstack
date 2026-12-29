/**
 * Simple fetch-based API client for Next.js routes
 * Routes handle auth via session cookies
 */

type Primitive = string | number | boolean | null | undefined;

type QueryParams = Record<string, Primitive>;

type Payload = object;

type ApiResponse<T> = {
  data: T;
};

/**
 * DELETE routes answer `204 No Content`; calling `response.json()` on an
 * empty body throws, which turned every successful delete into an error.
 */
export async function parseJsonBody<T>(
  response: Response,
): Promise<ApiResponse<T>> {
  if (response.status === 204 || response.status === 205) {
    return undefined as unknown as ApiResponse<T>;
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as ApiResponse<T>;
}

/**
 * Thrown for any non-2xx answer. The message keeps the old
 * `HTTP Error: <status>` text; `serverMessage` and `errorKey` carry what the
 * API route put in its `{ error, errorKey }` body, when it sent JSON.
 */
export class HttpError extends Error {
  constructor(
    public status: number,
    public serverMessage?: string,
    public errorKey?: string,
  ) {
    super(`HTTP Error: ${status}`);
    this.name = "HttpError";
  }
}

export async function toHttpError(response: Response): Promise<HttpError> {
  let serverMessage: string | undefined;
  let errorKey: string | undefined;
  try {
    // A gateway timeout or an HTML error page is not JSON, so parse loosely.
    const body = JSON.parse(await response.text());
    if (body && typeof body === "object") {
      if (typeof body.error === "string") serverMessage = body.error;
      if (typeof body.errorKey === "string") errorKey = body.errorKey;
    }
  } catch {
    // Keep the bare status.
  }
  return new HttpError(response.status, serverMessage, errorKey);
}

// Statuses whose message a route writes for the user to read. The others carry
// technical English text ("Internal server error", "Authentication required").
const USER_MESSAGE_STATUSES = [400, 409];

/**
 * Text to show the user for a failed request: the route's own message when it
 * was written for them, otherwise the screen's fallback. `classifyError` reads
 * `error.response.status`, which HttpError doesn't have, so it can't do this.
 */
export function getUserErrorMessage(error: unknown, fallback: string): string {
  if (
    error instanceof HttpError &&
    USER_MESSAGE_STATUSES.includes(error.status) &&
    error.serverMessage
  ) {
    return error.serverMessage;
  }
  return fallback;
}

// Callback for error handling
let onError: ((error: Error) => void) | null = null;

export function setErrorCallback(callback: (error: Error) => void) {
  onError = callback;
}

interface FetchOptions extends RequestInit {
  _retry?: boolean;
  params?: QueryParams;
}

const DEFAULT_TIMEOUT = 10_000;

function buildUrl(url: string, params?: QueryParams): string {
  if (!params) return url;

  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      searchParams.append(key, String(value));
    }
  });

  const queryString = searchParams.toString();
  return queryString ? `${url}?${queryString}` : url;
}

function resolveApiUrl(endpoint: string): string {
  if (endpoint.startsWith("http")) return endpoint;
  return `${process.env.NEXT_PUBLIC_API_URL || "/api"}${endpoint}`;
}

async function fetchWithTimeout(
  url: string,
  options: FetchOptions = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT);

  try {
    const response = await fetch(resolveApiUrl(url), {
      ...options,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

export const api = {
  async get<T>(
    endpoint: string,
    options?: FetchOptions,
  ): Promise<ApiResponse<T>> {
    try {
      const fetchOpts = options ? { ...options } : undefined;
      const finalUrl = buildUrl(endpoint, fetchOpts?.params);

      if (fetchOpts) delete fetchOpts.params;

      const response = await fetchWithTimeout(finalUrl, {
        ...fetchOpts,
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          ...fetchOpts?.headers,
        },
      });

      if (!response.ok) throw await toHttpError(response);

      return parseJsonBody<T>(response);
    } catch (error) {
      if (error instanceof Error) onError?.(error);
      throw error;
    }
  },

  async post<T>(
    endpoint: string,
    payload?: Payload,
    options?: FetchOptions,
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetchWithTimeout(endpoint, {
        ...options,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: payload ? JSON.stringify(payload) : undefined,
      });

      if (!response.ok) throw await toHttpError(response);

      return parseJsonBody<T>(response);
    } catch (error) {
      if (error instanceof Error) onError?.(error);
      throw error;
    }
  },

  async put<T>(
    endpoint: string,
    payload?: Payload,
    options?: FetchOptions,
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetchWithTimeout(endpoint, {
        ...options,
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: payload ? JSON.stringify(payload) : undefined,
      });

      if (!response.ok) throw await toHttpError(response);

      return parseJsonBody<T>(response);
    } catch (error) {
      if (error instanceof Error) onError?.(error);
      throw error;
    }
  },

  async patch<T>(
    endpoint: string,
    payload?: Payload,
    options?: FetchOptions,
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetchWithTimeout(endpoint, {
        ...options,
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: payload ? JSON.stringify(payload) : undefined,
      });

      if (!response.ok) throw await toHttpError(response);

      return parseJsonBody<T>(response);
    } catch (error) {
      if (error instanceof Error) onError?.(error);
      throw error;
    }
  },

  async delete<T>(
    endpoint: string,
    options?: FetchOptions,
  ): Promise<ApiResponse<T>> {
    try {
      const response = await fetchWithTimeout(endpoint, {
        ...options,
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
      });

      if (!response.ok) throw await toHttpError(response);

      return parseJsonBody<T>(response);
    } catch (error) {
      if (error instanceof Error) onError?.(error);
      throw error;
    }
  },
};

export const downloadFile = async (
  url: string,
  filename?: string,
): Promise<void> => {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const downloadUrl = window.URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = filename || "download";

    document.body.appendChild(link);
    link.click();
    link.remove();

    window.URL.revokeObjectURL(downloadUrl);
  } catch {
    throw new Error("Download failed");
  }
};
