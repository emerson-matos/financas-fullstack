import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { updateSession } from "./proxy";

type SetAll = (
  cookies: { name: string; value: string; options?: object }[],
  headers: Record<string, string>,
) => void;

const LIB_CACHE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Expires: "0",
  Pragma: "no-cache",
};

let mockUser: { id: string } | null = null;
let failRefresh = false;

vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    {
      cookies,
      cookieOptions,
    }: { cookies: { setAll: SetAll }; cookieOptions?: object },
  ) => ({
    auth: {
      getUser: async () => {
        // Simulate @supabase/ssr clearing the session after a failed refresh.
        // Like the library (applyServerStorage), merge the client's
        // cookieOptions over its defaults for the delete.
        if (failRefresh) {
          cookies.setAll(
            [
              {
                name: "sb-test-auth-token",
                value: "",
                options: {
                  path: "/",
                  sameSite: "lax",
                  httpOnly: false,
                  ...cookieOptions,
                  maxAge: 0,
                },
              },
            ],
            LIB_CACHE_HEADERS,
          );
        }
        return { data: { user: mockUser } };
      },
    },
  }),
}));

const req = (path: string) =>
  new NextRequest(new URL(path, "https://financas.test"), {
    headers: { cookie: "sb-test-auth-token=stale" },
  });

describe("updateSession", () => {
  beforeEach(() => {
    mockUser = null;
    failRefresh = false;
  });

  it("returns 401 for unauthenticated API requests and clears the dead session cookie", async () => {
    failRefresh = true;
    const res = await updateSession(req("/api/budgets"));

    expect(res.status).toBe(401);
    const cookie = res.cookies.get("sb-test-auth-token");
    expect(cookie?.value).toBe("");
    expect(cookie?.maxAge).toBe(0);
    expect(res.headers.get("Cache-Control")).toBe(LIB_CACHE_HEADERS["Cache-Control"]);
    expect(res.headers.get("Pragma")).toBe("no-cache");
  });

  it("redirects unauthenticated dashboard requests to login and clears the dead session cookie", async () => {
    failRefresh = true;
    const res = await updateSession(req("/dashboard/budgets"));

    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/auth/login");
    expect(location.searchParams.get("redirectTo")).toBe("/dashboard/budgets");
    expect(res.cookies.get("sb-test-auth-token")?.value).toBe("");
    expect(res.headers.get("Cache-Control")).toBe(LIB_CACHE_HEADERS["Cache-Control"]);
  });

  it("marks the redirect as uncacheable even when no cookies were written", async () => {
    const res = await updateSession(req("/dashboard"));

    expect(res.status).toBe(307);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("lets authenticated requests through", async () => {
    mockUser = { id: "user-1" };
    const res = await updateSession(req("/dashboard"));

    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  it("clears the dead session cookie with the Secure flag in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      failRefresh = true;
      const res = await updateSession(req("/api/budgets"));

      const cookie = res.cookies.get("sb-test-auth-token");
      expect(cookie?.value).toBe("");
      expect(cookie?.maxAge).toBe(0);
      expect(cookie?.secure).toBe(true);
      expect(cookie?.sameSite).toBe("lax");
      expect(cookie?.path).toBe("/");
      expect(cookie?.httpOnly).toBe(false);
      expect(res.headers.get("set-cookie")).toMatch(/;\s*Secure/i);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("marks authenticated API responses as private and uncacheable", async () => {
    mockUser = { id: "user-1" };
    const res = await updateSession(req("/api/budgets"));

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "private, no-cache, no-store, max-age=0, must-revalidate",
    );
  });

  it("keeps the library's cache headers on authenticated API responses that refreshed the session", async () => {
    mockUser = { id: "user-1" };
    failRefresh = true; // reuses the setAll path: library passes its headers
    const res = await updateSession(req("/api/budgets"));

    expect(res.headers.get("Cache-Control")).toBe(LIB_CACHE_HEADERS["Cache-Control"]);
    expect(res.headers.get("Pragma")).toBe("no-cache");
  });

  it("leaves public API routes cacheable", async () => {
    const res = await updateSession(req("/api/og"));

    expect(res.headers.get("Cache-Control")).toBeNull();
  });

  it("skips the auth check for public routes", async () => {
    const res = await updateSession(req("/auth/login"));
    expect(res.status).toBe(200);
  });
});
