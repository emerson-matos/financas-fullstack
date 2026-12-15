import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { NO_STORE_CACHE_CONTROL } from "@/lib/api/handlers";
import { authCookieOptions } from "@/lib/supabase/cookie-options";

// Routes that don't require authentication (O(1) lookup)
const PUBLIC_ROUTES = new Set([
  "/",
  "/auth/login",
  "/auth/sign-up",
  "/auth/sign-up-success",
  "/auth/forgot-password",
  "/auth/update-password",
  "/auth/confirm",
  "/auth/error",
  "/auth/oauth",
  "/privacy",
  "/terms",
]);

// Public API routes that don't need auth
const PUBLIC_API_ROUTES = new Set([
  "/api/og",
]);

// Check if the path is a public route
function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.has(pathname);
}

// Check if it's a public API route
function isPublicApiRoute(pathname: string): boolean {
  return PUBLIC_API_ROUTES.has(pathname);
}

// Routes that require authentication
function isProtectedRoute(pathname: string): boolean {
  return pathname.startsWith("/dashboard") || pathname.startsWith("/api");
}

// Carry the auth cookies @supabase/ssr wrote during getUser() (e.g. deleting
// the sb-*-auth-token cookies after a failed refresh) and its no-cache headers
// onto a response we build ourselves. Without this, the browser keeps a dead
// session cookie and every request repeats the failed refresh.
function withAuthState(
  response: NextResponse,
  supabaseResponse: NextResponse,
  authCacheHeaders: Record<string, string>,
): NextResponse {
  supabaseResponse.cookies
    .getAll()
    .forEach((cookie) => response.cookies.set(cookie));
  Object.entries(authCacheHeaders).forEach(([key, value]) =>
    response.headers.set(key, value),
  );
  // Auth-dependent responses must never be cached by a shared cache. Keep the
  // library's stricter value when it provided one.
  if (!authCacheHeaders["Cache-Control"]) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const { pathname } = request.nextUrl;

  // Skip auth check for public API routes
  if (isPublicApiRoute(pathname)) {
    return supabaseResponse;
  }

  // Skip auth check for public routes
  if (isPublicRoute(pathname) && !isProtectedRoute(pathname)) {
    return supabaseResponse;
  }

  // Cache headers (Cache-Control/Expires/Pragma) that @supabase/ssr asks us to
  // set whenever it writes auth cookies, so a CDN never caches one user's
  // session for another. The library only passes them on the first setAll call
  // per client, so keep them here and re-apply them if supabaseResponse is
  // rebuilt by a later call.
  const authCacheHeaders: Record<string, string> = {};

  // With Fluid compute, don't put this client in a global environment
  // variable. Always create a new one on each request.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: authCookieOptions(),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.assign(authCacheHeaders, headers);
          Object.entries(authCacheHeaders).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: If you remove getUser() and you use server-side rendering
  // with the Supabase client, your users may be randomly logged out.
  // getUser() validates the session against the Supabase Auth server on every
  // request (catching revoked sessions). The official example uses getClaims(),
  // which only verifies the JWT, so keep getUser() here as the stricter check.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // If accessing a protected route without authentication
  if (!user && isProtectedRoute(pathname)) {
    // For API routes, return 401 Unauthorized
    if (pathname.startsWith("/api")) {
      return withAuthState(
        NextResponse.json(
          { error: "Unauthorized", statusCode: 401 },
          { status: 401 },
        ),
        supabaseResponse,
        authCacheHeaders,
      );
    }

    // For dashboard routes, redirect to login
    const url = request.nextUrl.clone();
    url.pathname = "/auth/login";
    // Store the original URL to redirect back after login
    url.searchParams.set("redirectTo", pathname);
    return withAuthState(
      NextResponse.redirect(url),
      supabaseResponse,
      authCacheHeaders,
    );
  }

  // Every authenticated API response is per-user. Headers set on the
  // NextResponse.next() returned here reach the final response, so this also
  // covers route handlers that build their own NextResponse. Keep the
  // library's value when it set one (it is at least as strict).
  if (pathname.startsWith("/api") && !authCacheHeaders["Cache-Control"]) {
    supabaseResponse.headers.set("Cache-Control", NO_STORE_CACHE_CONTROL);
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  // If you're creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return supabaseResponse;
}
