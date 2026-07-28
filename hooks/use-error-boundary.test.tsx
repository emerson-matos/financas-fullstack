import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  useErrorBoundary,
  useAsyncError,
  useErrorBoundaryWithRetry,
} from "./use-error-boundary";

describe("useErrorBoundary", () => {
  it("should start without an error", () => {
    const { result } = renderHook(() => useErrorBoundary());

    expect(result.current.hasError).toBe(false);
    expect(result.current.error).toBeUndefined();
  });

  it("should set error state and call onError when handleError is invoked", () => {
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useErrorBoundary({ onError, enableGlobalErrorHandling: false }),
    );
    const error = new Error("boom");

    act(() => {
      result.current.handleError(error, { extra: "info" });
    });

    expect(result.current.hasError).toBe(true);
    expect(result.current.error).toBe(error);
    expect(onError).toHaveBeenCalledWith(error, { extra: "info" });
  });

  it("should reset the error state", () => {
    const { result } = renderHook(() =>
      useErrorBoundary({ enableGlobalErrorHandling: false }),
    );

    act(() => {
      result.current.handleError(new Error("boom"));
    });
    expect(result.current.hasError).toBe(true);

    act(() => {
      result.current.resetError();
    });
    expect(result.current.hasError).toBe(false);
    expect(result.current.error).toBeUndefined();
  });

  describe("global error handling", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("should capture unhandled window errors", () => {
      const { result } = renderHook(() => useErrorBoundary());

      act(() => {
        const event = new ErrorEvent("error", {
          error: new Error("global failure"),
          message: "global failure",
        });
        window.dispatchEvent(event);
      });

      expect(result.current.hasError).toBe(true);
      expect(result.current.error?.message).toBe("global failure");
    });

    it("should capture unhandled promise rejections", () => {
      const { result } = renderHook(() => useErrorBoundary());

      act(() => {
        const event = new Event(
          "unhandledrejection",
        ) as PromiseRejectionEvent & { reason: unknown };
        Object.defineProperty(event, "reason", {
          value: new Error("rejected"),
        });
        window.dispatchEvent(event);
      });

      expect(result.current.hasError).toBe(true);
      expect(result.current.error?.message).toBe("rejected");
    });
  });
});

describe("useAsyncError", () => {
  it("should throw the given error on the next render", () => {
    const { result } = renderHook(() => useAsyncError());

    expect(() => {
      act(() => {
        result.current(new Error("async failure"));
      });
    }).toThrow("async failure");
  });
});

describe("useErrorBoundaryWithRetry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should allow retrying up to the max retry count", () => {
    const { result } = renderHook(() => useErrorBoundaryWithRetry(2));

    act(() => {
      result.current.handleError(new Error("boom"));
    });
    expect(result.current.hasError).toBe(true);
    expect(result.current.canRetry).toBe(true);

    act(() => {
      result.current.retry();
    });
    expect(result.current.hasError).toBe(false);
    expect(result.current.retryCount).toBe(1);

    act(() => {
      result.current.handleError(new Error("boom again"));
    });
    act(() => {
      result.current.retry();
    });
    expect(result.current.retryCount).toBe(2);
    expect(result.current.canRetry).toBe(false);
  });

  it("should not retry beyond max retries", () => {
    const { result } = renderHook(() => useErrorBoundaryWithRetry(0));

    expect(result.current.canRetry).toBe(false);

    act(() => {
      result.current.retry();
    });
    expect(result.current.retryCount).toBe(0);
  });
});
