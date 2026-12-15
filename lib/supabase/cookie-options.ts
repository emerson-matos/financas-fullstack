import type { CookieOptionsWithName } from "@supabase/ssr";

/**
 * Cookie options for the Supabase auth cookie (sb-<ref>-auth-token), shared by
 * the browser, server and proxy clients so every writer (and the clearing path)
 * uses the same attributes. @supabase/ssr merges these over its defaults
 * (path=/, SameSite=Lax, httpOnly=false) for both set and delete.
 *
 * - `secure` only in production: dev runs on http://localhost too.
 * - Never `httpOnly`: the browser client reads the session from the cookie.
 */
export function authCookieOptions(): CookieOptionsWithName {
  return {
    path: "/",
    sameSite: "lax",
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
  };
}
