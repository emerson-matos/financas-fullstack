import { describe, it, expect, vi, afterEach } from "vitest";

type ClientFactory = (...args: unknown[]) => object;
const createServerClient = vi.fn<ClientFactory>(() => ({}));
const createBrowserClient = vi.fn<ClientFactory>(() => ({}));

vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => createServerClient(...args),
  createBrowserClient: (...args: unknown[]) => createBrowserClient(...args),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], set: () => {} }),
}));

import { authCookieOptions } from "./cookie-options";
import { createClient as createServerSupabase } from "./server";
import { createClient as createBrowserSupabase } from "./client";

type Options = { cookieOptions?: Record<string, unknown> };
const optionsOf = (mock: typeof createServerClient) =>
  (mock.mock.calls.at(-1)![2] as Options).cookieOptions;

describe("authCookieOptions", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    createServerClient.mockClear();
    createBrowserClient.mockClear();
  });

  it("sets Secure in production, keeping SameSite=Lax, path=/ and no HttpOnly", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(authCookieOptions()).toEqual({
      path: "/",
      sameSite: "lax",
      httpOnly: false,
      secure: true,
    });
  });

  it("does not set Secure outside production (http://localhost dev)", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(authCookieOptions().secure).toBe(false);
    expect(authCookieOptions().httpOnly).toBe(false);
  });

  it("is passed to the server client", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await createServerSupabase();
    expect(optionsOf(createServerClient)).toMatchObject({
      secure: true,
      sameSite: "lax",
      path: "/",
      httpOnly: false,
    });
  });

  it("is passed to the browser client", () => {
    vi.stubEnv("NODE_ENV", "production");
    createBrowserSupabase();
    expect(optionsOf(createBrowserClient)).toMatchObject({
      secure: true,
      sameSite: "lax",
      httpOnly: false,
    });
  });

  it("server and browser clients omit Secure in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    await createServerSupabase();
    createBrowserSupabase();
    expect(optionsOf(createServerClient)?.secure).toBe(false);
    expect(optionsOf(createBrowserClient)?.secure).toBe(false);
  });
});
